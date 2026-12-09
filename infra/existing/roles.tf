import {
  to = azurerm_role_assignment.backend_blob
  id = "/subscriptions/a3cecbbc-c41f-41da-9b8a-330c41d1f9e4/resourceGroups/rg-sbt-production/providers/Microsoft.Storage/storageAccounts/sbtextilesprod/blobServices/default/containers/product-images/providers/Microsoft.Authorization/roleAssignments/7b1276ca-04a5-420e-8762-ddf227eb89b4"
}

resource "azurerm_role_assignment" "backend_blob" {
  scope                = azurerm_storage_account.sbtextilesprod.id
  role_definition_name = "Storage Blob Data Contributor"
  principal_id         = azurerm_container_app.sbt_backend.identity[0].principal_id
}
