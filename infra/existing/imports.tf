import {
  to = azurerm_resource_group.main
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production"
}

import {
  to = azurerm_storage_account.sbtextilesprod
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.Storage/storageAccounts/sbtextilesprod"
}

import {
  to = azurerm_container_app_environment.sbt_production_standard_env
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/managedEnvironments/sbt-production-standard-env"
}

import {
  to = azurerm_container_app.sbt_database
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/containerApps/sbt-database"
}

import {
  to = azurerm_container_app.sbt_backend
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/containerApps/sbt-backend"
}

import {
  to = azurerm_container_app.sbt_frontend
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.App/containerApps/sbt-frontend"
}

