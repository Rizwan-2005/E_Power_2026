"""Transactional catalog and inventory services."""
from django.core.exceptions import ValidationError
from django.db import transaction

from apps.audit.services import record_audit_log

from .models import Inventory, Product, ProductImage, StockMovement, StockMovementReason


@transaction.atomic
def create_product_with_inventory(
    *,
    store,
    validated_data: dict,
    initial_stock: int = 0,
    low_stock_threshold: int = 5,
    is_available: bool = True,
    actor=None,
    request=None,
) -> Product:
    if initial_stock < 0:
        raise ValidationError({"stock_quantity": ["Initial stock cannot be negative."]})

    product = Product.objects.create(store=store, **validated_data)
    inventory = Inventory.objects.create(
        product=product,
        stock_quantity=initial_stock,
        reserved_quantity=0,
        low_stock_threshold=low_stock_threshold,
        is_available=is_available,
    )
    if initial_stock > 0:
        StockMovement.objects.create(
            inventory=inventory,
            delta=initial_stock,
            reason=StockMovementReason.RESTOCK,
            actor=actor,
            note="Initial stock on product creation",
        )
    record_audit_log(
        action="PRODUCT_CREATED",
        entity_type="Product",
        entity_id=product.id,
        actor=actor,
        changes={"sku": product.sku, "price": str(product.price), "initial_stock": initial_stock},
        request=request,
    )
    return product


@transaction.atomic
def adjust_inventory(
    *,
    product_id,
    delta: int,
    reason: str,
    actor=None,
    note: str = "",
    reference_order_id: str = "",
    is_available: bool | None = None,
    low_stock_threshold: int | None = None,
    request=None,
) -> Inventory:
    """Safely update inventory using row-level locking and non-negative guards."""
    inventory = Inventory.objects.select_for_update().get(product_id=product_id)
    new_stock = int(inventory.stock_quantity) + int(delta)

    if new_stock < 0:
        raise ValidationError(
            {"delta": [f"Inventory cannot become negative (current stock: {inventory.stock_quantity})."]}
        )
    if new_stock < int(inventory.reserved_quantity):
        raise ValidationError(
            {
                "delta": [
                    f"Stock cannot drop below reserved quantity ({inventory.reserved_quantity})."
                ]
            }
        )

    inventory.stock_quantity = new_stock
    update_fields = ["stock_quantity", "updated_at"]

    if is_available is not None:
        inventory.is_available = is_available
        update_fields.append("is_available")
    if low_stock_threshold is not None:
        if low_stock_threshold < 0:
            raise ValidationError({"low_stock_threshold": ["Threshold cannot be negative."]})
        inventory.low_stock_threshold = low_stock_threshold
        update_fields.append("low_stock_threshold")

    inventory.save(update_fields=update_fields)

    if delta != 0:
        StockMovement.objects.create(
            inventory=inventory,
            delta=int(delta),
            reason=reason,
            reference_order_id=reference_order_id,
            actor=actor,
            note=note[:255],
        )

    record_audit_log(
        action="INVENTORY_ADJUSTED",
        entity_type="Inventory",
        entity_id=inventory.id,
        actor=actor,
        changes={"delta": int(delta), "new_stock": new_stock, "reason": reason},
        request=request,
    )
    return inventory


@transaction.atomic
def add_product_image(product: Product, image_file, alt_text: str = "", is_primary: bool = False):
    has_existing = product.images.exists()
    if is_primary or not has_existing:
        product.images.filter(is_primary=True).update(is_primary=False)
        is_primary = True
    return ProductImage.objects.create(
        product=product,
        image=image_file,
        alt_text=alt_text,
        is_primary=is_primary,
    )


def assert_product_orderable(product: Product, quantity: int) -> None:
    """Reusable guard ensuring unavailable/out-of-stock products cannot be ordered."""
    if quantity <= 0:
        raise ValidationError({"quantity": ["Quantity must be at least 1."]})
    if not product.is_active:
        raise ValidationError({"product_id": [f"{product.name} is no longer available."]})
    inventory = getattr(product, "inventory", None)
    if not inventory or not inventory.is_available:
        raise ValidationError({"product_id": [f"{product.name} is currently unavailable."]})
    available = inventory.available_quantity
    if available < quantity:
        raise ValidationError(
            {"product_id": [f"Only {available} item(s) of {product.name} are available."]}
        )
