# __generated__ by Terraform
# Please review these resources and move them into your main configuration files.

# __generated__ by Terraform from "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production"
resource "azurerm_resource_group" "main" {
  location   = "southindia"
  managed_by = null
  name       = "rg-sbt-production"
  tags       = {}
}

# __generated__ by Terraform
resource "azurerm_container_app" "sbt_database" {
  lifecycle {
    ignore_changes = [secret, template]
  }
  container_app_environment_id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/managedEnvironments/sbt-production-standard-env"
  max_inactive_revisions       = 100
  name                         = "sbt-database"
  resource_group_name          = "rg-sbt-production"
  revision_mode                = "Single"
  tags                         = {}
  workload_profile_name        = "Consumption"
  identity {
    identity_ids = []
    type         = "SystemAssigned"
  }
  ingress {
    allow_insecure_connections = false
    client_certificate_mode    = null
    exposed_port               = 5432
    external_enabled           = false
    target_port                = 5432
    transport                  = "tcp"
    traffic_weight {
      label           = null
      latest_revision = true
      percentage      = 100
      revision_suffix = null
    }
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "app-db-password"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "postgrespassword"
    value               = null # sensitive
  }
  template {
    cooldown_period_in_seconds       = 300
    max_replicas                     = 1
    min_replicas                     = 0
    polling_interval_in_seconds      = 30
    termination_grace_period_seconds = 0
    container {
      args    = []
      command = []
      cpu     = 1
      image   = "docker.io/postgres:16"
      memory  = "2Gi"
      name    = "sbt-database"
      env {
        name        = "POSTGRES_DB"
        secret_name = null
        value       = "textiles"
      }
      env {
        name        = "POSTGRES_USER"
        secret_name = null
        value       = "textiles_user"
      }
      env {
        name        = "POSTGRES_PASSWORD"
        secret_name = "postgrespassword"
        value       = null
      }
      env {
        name        = "PGDATA"
        secret_name = null
        value       = "/var/lib/postgresql/data/pgdata2"
      }
      env {
        name        = "APP_DB_PASSWORD"
        secret_name = "app-db-password"
        value       = null
      }
      liveness_probe {
        failure_count_threshold = 3
        host                    = null
        initial_delay           = 0
        interval_seconds        = 10
        port                    = 5432
        timeout                 = 5
        transport               = "TCP"
      }
      readiness_probe {
        failure_count_threshold = 48
        host                    = null
        initial_delay           = 0
        interval_seconds        = 5
        port                    = 5432
        success_count_threshold = 1
        timeout                 = 5
        transport               = "TCP"
      }
      startup_probe {
        failure_count_threshold = 240
        host                    = null
        initial_delay           = 1
        interval_seconds        = 5
        port                    = 5432
        timeout                 = 5
        transport               = "TCP"
      }
      volume_mounts {
        name     = "postgres-recovery"
        path     = "/var/lib/postgresql/data"
        sub_path = null
      }
    }
    tcp_scale_rule {
      name                = "tcp-scaler"
      concurrent_requests = "10"
    }
    volume {
      mount_options = "uid=999,gid=999,file_mode=0600,dir_mode=0700,nobrl"
      name          = "postgres-data-volume"
      storage_name  = "sbt-postgres-storage"
      storage_type  = "AzureFile"
    }
    volume {
      mount_options = "uid=999,gid=999,file_mode=0600,dir_mode=0700,nobrl"
      name          = "postgres-recovery"
      storage_name  = "postgres-recovery"
      storage_type  = "AzureFile"
    }
  }
}

# __generated__ by Terraform
resource "azurerm_container_app" "sbt_frontend" {
  lifecycle {
    ignore_changes = [secret, template]
  }
  container_app_environment_id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/managedEnvironments/sbt-production-standard-env"
  max_inactive_revisions       = 100
  name                         = "sbt-frontend"
  resource_group_name          = "rg-sbt-production"
  revision_mode                = "Single"
  tags                         = {}
  workload_profile_name        = "Consumption"
  ingress {
    allow_insecure_connections = false
    client_certificate_mode    = "ignore"
    external_enabled           = true
    target_port                = 8080
    transport                  = "auto"
    traffic_weight {
      label           = null
      latest_revision = true
      percentage      = 100
      revision_suffix = null
    }
  }
  registry {
    identity             = null
    password_secret_name = "reg-pswd-7cbea622-a7b8"
    server               = "registry.hub.docker.com"
    username             = "ragdocker812"
  }
  registry {
    identity             = null
    password_secret_name = "dockerio-ragdocker812"
    server               = "docker.io"
    username             = "ragdocker812"
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "dockerio-ragdocker812"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "reg-pswd-7cbea622-a7b8"
    value               = null # sensitive
  }
  template {
    cooldown_period_in_seconds       = 300
    max_replicas                     = 1
    min_replicas                     = 0
    polling_interval_in_seconds      = 30
    termination_grace_period_seconds = 0
    container {
      args    = []
      command = []
      cpu     = 0.5
      image   = "docker.io/ragdocker812/sri-bhagyalakshmi-textiles:frontend-014"
      memory  = "1Gi"
      name    = "sbt-frontend"
      env {
        name        = "BACKEND_URL"
        secret_name = null
        value       = "https://sbt-backend.internal.niceriver-151594b0.centralindia.azurecontainerapps.io"
      }
      liveness_probe {
        failure_count_threshold = 3
        host                    = null
        initial_delay           = 0
        interval_seconds        = 10
        port                    = 8080
        timeout                 = 5
        transport               = "TCP"
      }
      readiness_probe {
        failure_count_threshold = 48
        host                    = null
        initial_delay           = 0
        interval_seconds        = 5
        port                    = 8080
        success_count_threshold = 1
        timeout                 = 5
        transport               = "TCP"
      }
      startup_probe {
        failure_count_threshold = 240
        host                    = null
        initial_delay           = 1
        interval_seconds        = 1
        port                    = 8080
        timeout                 = 3
        transport               = "TCP"
      }
    }
    http_scale_rule {
      concurrent_requests = "10"
      name                = "http-scaler"
    }
  }
}

# __generated__ by Terraform
resource "azurerm_container_app_environment" "sbt_production_standard_env" {
  dapr_application_insights_connection_string = null # sensitive
  infrastructure_resource_group_name          = null
  infrastructure_subnet_id                    = null
  location                                    = "centralindia"
  log_analytics_workspace_id                  = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.OperationalInsights/workspaces/workspace-rgsbtproductionTQVB"
  logs_destination                            = "log-analytics"
  mutual_tls_enabled                          = false
  name                                        = "sbt-production-standard-env"
  public_network_access                       = "Enabled"
  resource_group_name                         = "rg-sbt-production"
  tags                                        = {}
  workload_profile {
    maximum_count         = 0
    minimum_count         = 0
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}

# __generated__ by Terraform
resource "azurerm_container_app" "sbt_backend" {
  lifecycle {
    ignore_changes = [secret, template]
  }
  container_app_environment_id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/managedEnvironments/sbt-production-standard-env"
  max_inactive_revisions       = 100
  name                         = "sbt-backend"
  resource_group_name          = "rg-sbt-production"
  revision_mode                = "Single"
  tags                         = {}
  workload_profile_name        = "Consumption"
  identity {
    identity_ids = []
    type         = "SystemAssigned"
  }
  ingress {
    allow_insecure_connections = false
    client_certificate_mode    = "ignore"
    external_enabled           = false
    target_port                = 3000
    transport                  = "auto"
    traffic_weight {
      label           = null
      latest_revision = true
      percentage      = 100
      revision_suffix = null
    }
  }
  registry {
    identity             = null
    password_secret_name = "reg-pswd-6fb06c48-982a"
    server               = "registry.hub.docker.com"
    username             = "ragdocker812"
  }
  registry {
    identity             = null
    password_secret_name = "dockerio-ragdocker812"
    server               = "docker.io"
    username             = "ragdocker812"
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "admin-password"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "audit-hmac-key"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "database-url"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "dockerio-ragdocker812"
    value               = null # sensitive
  }
  secret {
    identity            = null
    key_vault_secret_id = null
    name                = "reg-pswd-6fb06c48-982a"
    value               = null # sensitive
  }
  template {
    cooldown_period_in_seconds       = 300
    max_replicas                     = 1
    min_replicas                     = 0
    polling_interval_in_seconds      = 30
    termination_grace_period_seconds = 0
    container {
      args    = []
      command = []
      cpu     = 0.5
      image   = "docker.io/ragdocker812/sri-bhagyalakshmi-textiles:backend-014"
      memory  = "1Gi"
      name    = "sbt-backend"
      env {
        name        = "NODE_ENV"
        secret_name = null
        value       = "production"
      }
      env {
        name        = "PORT"
        secret_name = null
        value       = "3000"
      }
      env {
        name        = "DATA_DIR"
        secret_name = null
        value       = "/data"
      }
      env {
        name        = "TRUST_PROXY"
        secret_name = null
        value       = "1"
      }
      env {
        name        = "DATABASE_URL"
        secret_name = "database-url"
        value       = null
      }
      env {
        name        = "ADMIN_PASSWORD"
        secret_name = "admin-password"
        value       = null
      }
      env {
        name        = "AZURE_STORAGE_ACCOUNT"
        secret_name = null
        value       = "sbtextilesprod"
      }
      env {
        name        = "AUDIT_HMAC_KEY"
        secret_name = "audit-hmac-key"
        value       = null
      }
      liveness_probe {
        failure_count_threshold = 3
        host                    = null
        initial_delay           = 0
        interval_seconds        = 10
        port                    = 3000
        timeout                 = 5
        transport               = "TCP"
      }
      readiness_probe {
        failure_count_threshold = 48
        host                    = null
        initial_delay           = 0
        interval_seconds        = 5
        port                    = 3000
        success_count_threshold = 1
        timeout                 = 5
        transport               = "TCP"
      }
      startup_probe {
        failure_count_threshold = 240
        host                    = null
        initial_delay           = 1
        interval_seconds        = 1
        port                    = 3000
        timeout                 = 3
        transport               = "TCP"
      }
    }
    http_scale_rule {
      concurrent_requests = "10"
      name                = "http-scaler"
    }
  }
}

# __generated__ by Terraform
resource "azurerm_storage_account" "sbtextilesprod" {
  access_tier                       = "Hot"
  account_kind                      = "StorageV2"
  account_replication_type          = "LRS"
  account_tier                      = "Standard"
  allow_nested_items_to_be_public   = false
  allowed_copy_scope                = null
  cross_tenant_replication_enabled  = false
  default_to_oauth_authentication   = false
  dns_endpoint_type                 = "Standard"
  edge_zone                         = null
  https_traffic_only_enabled        = true
  infrastructure_encryption_enabled = false
  is_hns_enabled                    = false
  large_file_share_enabled          = false
  local_user_enabled                = true
  location                          = "southindia"
  min_tls_version                   = "TLS1_2"
  name                              = "sbtextilesprod"
  nfsv3_enabled                     = false
  provisioned_billing_model_version = null
  public_network_access_enabled     = true
  queue_encryption_key_type         = "Service"
  resource_group_name               = "rg-sbt-production"
  sftp_enabled                      = false
  shared_access_key_enabled         = true
  table_encryption_key_type         = "Service"
  tags = {
    CostCenter  = "SmallBusiness"
    Environment = "Production"
    ManagedBy   = "Ragul"
    Project     = "SriBhagyalakshmiTextiles"
  }
  blob_properties {
    change_feed_enabled           = false
    last_access_time_enabled      = false
    versioning_enabled            = false
    container_delete_retention_policy {
      days = 7
    }
    delete_retention_policy {
      days                     = 7
      permanent_delete_enabled = false
    }
  }
  share_properties {
    retention_policy {
      days = 14
    }
  }
}
