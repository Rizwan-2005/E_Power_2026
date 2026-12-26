"""Management command to idempotently create or promote a Platform Admin."""
import os

from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import User, UserRole


class Command(BaseCommand):
    help = "Create a localEpower platform administrator account using env vars or CLI options."

    def add_arguments(self, parser):
        parser.add_argument("--email", default=os.environ.get("ADMIN_EMAIL", ""))
        parser.add_argument("--full-name", default=os.environ.get("ADMIN_FULL_NAME", "Platform Admin"))
        parser.add_argument("--password", default=os.environ.get("ADMIN_PASSWORD", ""))

    def handle(self, *args, **options):
        email = (options["email"] or "").strip().lower()
        password = options["password"] or ""
        full_name = (options["full_name"] or "Platform Admin").strip()

        if not email or not password:
            raise CommandError(
                "Provide --email and --password (or set ADMIN_EMAIL and ADMIN_PASSWORD env vars)."
            )

        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "full_name": full_name,
                "role": UserRole.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )
        if not created:
            user.full_name = full_name
            user.role = UserRole.ADMIN
            user.is_staff = True
            user.is_superuser = True
            user.is_active = True
        user.set_password(password)
        user.save()

        verb = "Created" if created else "Updated"
        self.stdout.write(self.style.SUCCESS(f"{verb} platform admin: {user.email}"))
