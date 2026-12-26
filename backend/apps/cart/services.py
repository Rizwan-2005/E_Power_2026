from django.db import transaction

from apps.accounts.models import ApprovalStatus, CustomerProfile
from apps.catalog.models import Product
from apps.catalog.services import assert_product_orderable

from .models import Cart, CartItem


class StoreConflictError(Exception):
    def __init__(self, current_store, requested_store):
        self.current_store = current_store
        self.requested_store = requested_store
        super().__init__(
            f"Your cart contains items from {current_store.name}. Clear cart to add from {requested_store.name}?"
        )


def get_or_create_cart(customer_profile: CustomerProfile) -> Cart:
    cart, _ = Cart.objects.select_related("store").get_or_create(customer=customer_profile)
    return cart


@transaction.atomic
def add_item_to_cart(
    *,
    customer_profile: CustomerProfile,
    product_id,
    quantity: int,
    replace_cart: bool = False,
) -> Cart:
    product = (
        Product.objects.select_related("store__vendor__user", "inventory")
        .filter(
            pk=product_id,
            is_active=True,
            store__approval_status=ApprovalStatus.APPROVED,
            store__is_active=True,
            store__vendor__approval_status=ApprovalStatus.APPROVED,
            store__vendor__user__is_active=True,
        )
        .first()
    )
    if not product:
        raise Product.DoesNotExist("Product not found or currently unavailable.")

    cart = Cart.objects.select_for_update().select_related("store").filter(customer=customer_profile).first()
    if cart is None:
        cart = Cart.objects.create(customer=customer_profile, store=product.store)

    if cart.store_id and cart.store_id != product.store_id and cart.items.exists():
        if not replace_cart:
            raise StoreConflictError(cart.store, product.store)
        cart.items.all().delete()
        cart.store = product.store
        cart.save(update_fields=["store", "updated_at"])
    elif not cart.store_id:
        cart.store = product.store
        cart.save(update_fields=["store", "updated_at"])

    existing = CartItem.objects.filter(cart=cart, product=product).first()
    target_qty = (existing.quantity + quantity) if existing else quantity
    assert_product_orderable(product, target_qty)

    if existing:
        existing.quantity = target_qty
        existing.save(update_fields=["quantity", "updated_at"])
    else:
        CartItem.objects.create(cart=cart, product=product, quantity=target_qty)

    return _reload_cart(cart.id)


@transaction.atomic
def update_cart_item_quantity(*, customer_profile: CustomerProfile, item_id, quantity: int) -> Cart:
    cart = get_or_create_cart(customer_profile)
    item = CartItem.objects.select_related("product__inventory").get(pk=item_id, cart=cart)
    assert_product_orderable(item.product, quantity)
    item.quantity = quantity
    item.save(update_fields=["quantity", "updated_at"])
    return _reload_cart(cart.id)


@transaction.atomic
def remove_cart_item(*, customer_profile: CustomerProfile, item_id) -> Cart:
    cart = get_or_create_cart(customer_profile)
    item = CartItem.objects.get(pk=item_id, cart=cart)
    item.delete()
    if not cart.items.exists():
        cart.store = None
        cart.save(update_fields=["store", "updated_at"])
    return _reload_cart(cart.id)


@transaction.atomic
def clear_cart(*, customer_profile: CustomerProfile) -> Cart:
    cart = get_or_create_cart(customer_profile)
    cart.items.all().delete()
    cart.store = None
    cart.save(update_fields=["store", "updated_at"])
    return _reload_cart(cart.id)


def _reload_cart(cart_id) -> Cart:
    return (
        Cart.objects.select_related("store")
        .prefetch_related("items__product__inventory", "items__product__images")
        .get(pk=cart_id)
    )
