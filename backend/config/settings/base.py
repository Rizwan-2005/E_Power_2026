if DB_ENGINE == "mysql":
    db_host = os.environ.get("DB_HOST", "127.0.0.1")
    db_options = {
        "charset": "utf8mb4",
        "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
    }
    db_ssl_ca = os.environ.get("DB_SSL_CA", "").strip()
    db_ssl_required = env_bool("DB_SSL_REQUIRED", db_host.endswith(".tidbcloud.com"))
    if db_ssl_ca:
        db_options["ssl"] = {"ca": db_ssl_ca}
    elif db_ssl_required:
        default_ca = "/etc/ssl/certs/ca-certificates.crt"
        if os.path.exists(default_ca):
            db_options["ssl"] = {"ca": default_ca}
        else:
            db_options["ssl_mode"] = "VERIFY_IDENTITY"

    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.mysql",
            "NAME": os.environ.get("DB_NAME", "hyperlocal_db"),
            "USER": os.environ.get("DB_USER", "hyperlocal_user"),
            "PASSWORD": os.environ.get("DB_PASSWORD", ""),
            "HOST": db_host,
            "PORT": os.environ.get("DB_PORT", "3306"),
            "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
            "OPTIONS": db_options,
        }
    }
