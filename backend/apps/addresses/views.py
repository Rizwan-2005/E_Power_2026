from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from common.responses import success_response

from .models import Address
from .serializers import AddressSerializer


class AddressListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        addresses = Address.objects.filter(user=request.user)
        return success_response(
            data={"items": AddressSerializer(addresses, many=True).data},
            message="Addresses retrieved.",
        )

    @transaction.atomic
    def post(self, request):
        serializer = AddressSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        has_any = Address.objects.filter(user=request.user).exists()
        is_default = serializer.validated_data.get("is_default", False) or not has_any
        if is_default:
            Address.objects.filter(user=request.user, is_default=True).update(is_default=False)
        address = serializer.save(user=request.user, is_default=is_default)
        return success_response(
            data={"address": AddressSerializer(address).data},
            message="Address saved.",
            status_code=status.HTTP_201_CREATED,
        )


class AddressDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def _get(self, request, address_id):
        return get_object_or_404(Address, pk=address_id, user=request.user)

    def get(self, request, address_id):
        return success_response(
            data={"address": AddressSerializer(self._get(request, address_id)).data},
            message="Address retrieved.",
        )

    @transaction.atomic
    def patch(self, request, address_id):
        address = self._get(request, address_id)
        serializer = AddressSerializer(address, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("is_default"):
            Address.objects.filter(user=request.user, is_default=True).exclude(pk=address.pk).update(
                is_default=False
            )
        updated = serializer.save()
        return success_response(
            data={"address": AddressSerializer(updated).data},
            message="Address updated.",
        )

    def delete(self, request, address_id):
        address = self._get(request, address_id)
        was_default = address.is_default
        address.delete()
        if was_default:
            next_addr = Address.objects.filter(user=request.user).first()
            if next_addr:
                next_addr.is_default = True
                next_addr.save(update_fields=["is_default"])
        return success_response(message="Address deleted.")


class AddressSetDefaultView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, address_id):
        address = get_object_or_404(Address, pk=address_id, user=request.user)
        Address.objects.filter(user=request.user, is_default=True).update(is_default=False)
        address.is_default = True
        address.save(update_fields=["is_default", "updated_at"])
        return success_response(
            data={"address": AddressSerializer(address).data},
            message="Default address updated.",
        )
