"""Transactional checkout, stock reservation/deduction, and pricing services."""
import secrets
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts.models import ApprovalStatus, CustomerProfile
from apps.addresses.models import Address
from apps.audit.services import record_audit_log
from apps.cart.models import Cart
from apps.catalog.models import Inventory, StockMovement, StockMovementReason
from apps.finance.models import PlatformSettings
from apps.promotions.models import Coupon, CouponRedemption
from common.geo import haversine_km

from .models import Order, OrderItem, OrderPaymentStatus, OrderStatus, OrderStatusHistory, PaymentMethod


def _generate_order_number() -> str:
    date_part = timezone.now().strftime("%y%m%d")
    rand_part = secrets.token_hex(3).upper()
    return f"HL-{date_part}-{rand_part}"


def _snapshot_address(address: Address) -> dict:
    return {
        "label": address.label,
        "recipient_name": address.recipient_name,
        "phone": address.phone,
        "line1": address.line1,
        "line2": address.line2,
        "landmark": address.landmark,
        "city": address.city,
        "state": address.state,
        "postal_code": address.postal_code,
        "latitude": str(address.latitude) if address.latitude is not None else None,
        "longitude": str(address.longitude) if address.longitude is not None else None,
    }


def compute_checkout_totals(*, cart: Cart, customer: CustomerProfile, address: Address | None, coupon_code: str = ""):
    items = list(cart.items.select_related("product__inventory").all())
    if not items:
        raise ValidationError({"cart": ["Your cart is empty."]})
    store = cart.store
    if not store or store.approval_status != ApprovalStatus.APPROVED or not store.is_active:
        raise ValidationError({"store": ["This store is no longer accepting orders."]})
    if not store.is_open:
        raise ValidationError({"store": [f"{store.name} is currently closed."]})

    subtotal = Decimal("0.00")
    tax_amount = Decimal("0.00")
    for item in items:
        unit_price = Decimal(item.product.price)
        line_total = (unit_price * item.quantity).quantize(Decimal("0.01"))
        subtotal += line_total
        tax_amount += (line_total * Decimal(item.product.tax_rate) / Decimal("100")).quantize(
            Decimal("0.01")
        )

    if subtotal < Decimal(store.min_order_amount):
        raise ValidationError(
            {"cart": [f"Minimum order amount for {store.name} is ₹{store.min_order_amount}."]}
        )

    coupon = None
    discount_amount = Decimal("0.00")
    cleaned_code = (coupon_code or "").strip().upper()
    if cleaned_code:
        coupon = Coupon.objects.filter(code=cleaned_code).first()
        if not coupon:
            raise ValidationError({"coupon_code": ["Invalid coupon code."]})
        try:
            discount_amount = coupon.calculate_discount(
                subtotal=subtotal, customer=customer, store=store
            )
        except ValidationError as exc:
            raise ValidationError({"coupon_code": list(exc.messages)}) from exc

    distance_km = 2.0
    if address and address.latitude is not None and address.longitude is not None:
        distance_km = round(haversine_km(address.latitude, address.longitude, store.latitude, store.longitude), 2)

    settings_obj = PlatformSettings.get_solo()
    delivery_fee = settings_obj.calculate_delivery_fee(subtotal - discount_amount, distance_km)
    total_amount = max(Decimal("0.00"), subtotal - discount_amount + tax_amount + delivery_fee).quantize(
        Decimal("0.01")
    )
    return {
        "items": items,
        "store": store,
        "coupon": coupon,
        "subtotal": subtotal.quantize(Decimal("0.01")),
        "discount_amount": discount_amount.quantize(Decimal("0.01")),
        "tax_amount": tax_amount.quantize(Decimal("0.01")),
        "delivery_fee": delivery_fee,
        "total_amount": total_amount,
        "distance_km": Decimal(str(round(distance_km, 2))),
    }


@transaction.atomic
def create_order_from_cart(
    *,
    customer: CustomerProfile,
    address_id,
    payment_method: str,
    coupon_code: str = "",
    customer_notes: str = "",
    idempotency_key: str = "",
    request=None,
) -> tuple[Order, bool]:
    """Create Order inside atomic transaction. Returns (order, created)."""
    cleaned_idem = (idempotency_key or "").strip() or None
    if cleaned_idem:
        existing = Order.objects.filter(idempotency_key=cleaned_idem, customer=customer).first()
        if existing:
            return existing, False

    address = Address.objects.filter(pk=address_id, user=customer.user).first()
    if not address:
        raise ValidationError({"address_id": ["Selected delivery address was not found."]})

    cart = (
        Cart.objects.select_for_update()
        .select_related("store")
        .filter(customer=customer)
        .first()
    )
    if not cart or not cart.items.exists():
        raise ValidationError({"cart": ["Your cart is empty."]})

    totals = compute_checkout_totals(
        cart=cart, customer=customer, address=address, coupon_code=coupon_code
    )
    items = totals["items"]
    store = totals["store"]
    coupon = totals["coupon"]

    # Lock inventory rows deterministically by product_id to prevent deadlocks & overselling
    product_ids = sorted({item.product_id for item in items}, key=str)
    inventories = {
        inv.product_id: inv
        for inv in Inventory.objects.select_for_update()
        .select_related("product")
        .filter(product_id__in=product_ids)
    }

    for item in items:
        inv = inventories.get(item.product_id)
        if not item.product.is_active or not inv or not inv.is_available:
            raise ValidationError(
                {"product_id": [f"{item.product.name} is currently unavailable."]}
            )
        if inv.available_quantity < item.quantity:
            raise ValidationError(
                {
                    "product_id": [
                        f"Only {inv.available_quantity} item(s) of {item.product.name} are available."
                    ]
                }
            )

    is_cod = payment_method == PaymentMethod.COD
    initial_status = OrderStatus.PLACED if is_cod else OrderStatus.PENDING_PAYMENT
    initial_payment_status = OrderPaymentStatus.COD_PENDING if is_cod else OrderPaymentStatus.PENDING

    order = Order.objects.create(
        order_number=_generate_order_number(),
        customer=customer,
        store=store,
        status=initial_status,
        payment_method=payment_method,
        payment_status=initial_payment_status,
        subtotal=totals["subtotal"],
        discount_amount=totals["discount_amount"],
        tax_amount=totals["tax_amount"],
        delivery_fee=totals["delivery_fee"],
        total_amount=totals["total_amount"],
        coupon=coupon,
        coupon_code_snapshot=coupon.code if coupon else "",
        delivery_address_snapshot=_snapshot_address(address),
        distance_km=totals["distance_km"],
        customer_notes=customer_notes,
        idempotency_key=cleaned_idem,
        placed_at=timezone.now() if is_cod else None,
        stock_deducted=is_cod,
    )

    OrderItem.objects.bulk_create(
        [
            OrderItem(
                order=order,
                product=item.product,
                product_name_snapshot=item.product.name,
                sku_snapshot=item.product.sku,
                unit_snapshot=item.product.unit,
                unit_price_snapshot=Decimal(item.product.price),
                tax_rate_snapshot=Decimal(item.product.tax_rate),
                quantity=item.quantity,
                line_total=(Decimal(item.product.price) * item.quantity).quantize(Decimal("0.01")),
            )
            for item in items
        ]
    )

    # Reserve stock for online payments; deduct immediately for COD
    for item in items:
        inv = inventories[item.product_id]
        if is_cod:
            inv.stock_quantity -= item.quantity
            inv.save(update_fields=["stock_quantity", "updated_at"])
            StockMovement.objects.create(
                inventory=inv,
                delta=-item.quantity,
                reason=StockMovementReason.DEDUCT,
                reference_order_id=str(order.id),
                actor=customer.user,
                note=f"COD order {order.order_number}",
            )
        else:
            inv.reserved_quantity += item.quantity
            inv.save(update_fields=["reserved_quantity", "updated_at"])
            StockMovement.objects.create(
                inventory=inv,
                delta=-item.quantity,
                reason=StockMovementReason.RESERVE,
                reference_order_id=str(order.id),
                actor=customer.user,
                note=f"Online checkout reservation {order.order_number}",
            )

    if coupon:
        Coupon.objects.filter(pk=coupon.pk).update(used_count=F("used_count") + 1)
        CouponRedemption.objects.create(
            coupon=coupon,
            customer=customer,
            order=order,
            discount_applied=totals["discount_amount"],
        )

    OrderStatusHistory.objects.create(
        order=order,
        from_status="",
        to_status=initial_status,
        actor=customer.user,
        actor_role=customer.user.role,
        note="COD order placed" if is_cod else "Awaiting Razorpay payment verification",
    )

    if is_cod:
        from apps.payments.models import Payment, PaymentStatus

        Payment.objects.create(
            order=order,
            method=PaymentMethod.COD,
            status=PaymentStatus.INITIATED,
            amount=order.total_amount,
            currency="INR",
            idempotency_key=f"cod-{order.id}",
        )
        cart.items.all().delete()
        cart.store = None
        cart.save(update_fields=["store", "updated_at"])

    record_audit_log(
        action="ORDER_CREATED",
        entity_type="Order",
        entity_id=order.id,
        actor=customer.user,
        changes={
            "order_number": order.order_number,
            "payment_method": payment_method,
            "total_amount": str(order.total_amount),
            "status": initial_status,
        },
        request=request,
    )
    return order, True


@transaction.atomic
def mark_order_paid_and_place(order: Order, actor=None, note: str = "Razorpay payment verified") -> Order:
    """Idempotently convert reservation to actual deduction and transition PENDING_PAYMENT -> PLACED."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_status == OrderPaymentStatus.PAID and order.status != OrderStatus.PENDING_PAYMENT:
        return order

    if not order.stock_deducted and not order.stock_released:
        items = list(order.items.all())
        product_ids = sorted({i.product_id for i in items if i.product_id}, key=str)
        inventories = {
            inv.product_id: inv
            for inv in Inventory.objects.select_for_update().filter(product_id__in=product_ids)
        }
        for item in items:
            inv = inventories.get(item.product_id)
            if not inv:
                continue
            inv.reserved_quantity = max(0, inv.reserved_quantity - item.quantity)
            inv.stock_quantity = max(0, inv.stock_quantity - item.quantity)
            inv.save(update_fields=["stock_quantity", "reserved_quantity", "updated_at"])
            StockMovement.objects.create(
                inventory=inv,
                delta=-item.quantity,
                reason=StockMovementReason.DEDUCT,
                reference_order_id=str(order.id),
                actor=actor,
                note=f"Payment verified {order.order_number}",
            )
        order.stock_deducted = True

    previous = order.status
    order.status = OrderStatus.PLACED
    order.payment_status = OrderPaymentStatus.PAID
    order.placed_at = timezone.now()
    order.save(update_fields=["status", "payment_status", "placed_at", "stock_deducted", "updated_at"])

    OrderStatusHistory.objects.create(
        order=order,
        from_status=previous,
        to_status=OrderStatus.PLACED,
        actor=actor,
        actor_role=getattr(actor, "role", "SYSTEM") if actor else "SYSTEM",
        note=note,
    )

    # Clear customer cart for this store once paid
    cart = Cart.objects.filter(customer=order.customer, store=order.store).first()
    if cart:
        cart.items.all().delete()
        cart.store = None
        cart.save(update_fields=["store", "updated_at"])
    return order


@transaction.atomic
def release_order_stock(order: Order, *, reason: str = "Payment failed", restore_deducted: bool = False) -> Order:
    """Safely release reserved stock (or restore deducted stock on cancel/reject) once."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.stock_released:
        return order

    items = list(order.items.all())
    product_ids = sorted({i.product_id for i in items if i.product_id}, key=str)
    inventories = {
        inv.product_id: inv
        for inv in Inventory.objects.select_for_update().filter(product_id__in=product_ids)
    }
    for item in items:
        inv = inventories.get(item.product_id)
        if not inv:
            continue
        if order.stock_deducted and restore_deducted:
            inv.stock_quantity += item.quantity
            inv.save(update_fields=["stock_quantity", "updated_at"])
            StockMovement.objects.create(
                inventory=inv,
                delta=item.quantity,
                reason=StockMovementReason.RELEASE,
                reference_order_id=str(order.id),
                note=reason,
            )
        elif not order.stock_deducted:
            inv.reserved_quantity = max(0, inv.reserved_quantity - item.quantity)
            inv.save(update_fields=["reserved_quantity", "updated_at"])
            StockMovement.objects.create(
                inventory=inv,
                delta=item.quantity,
                reason=StockMovementReason.RELEASE,
                reference_order_id=str(order.id),
                note=reason,
            )
    order.stock_released = True
    order.save(update_fields=["stock_released", "updated_at"])
    return order
