import { inventoryProjection } from "../../../atoms/inventory.ts"

/**
 * Owner access and audit history.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessQueries = {
  "devices": inventoryProjection("devices"),
  "sessions": inventoryProjection("sessions"),
  "audit": inventoryProjection("audit"),
  "shares": inventoryProjection("shares"),
  "guests": inventoryProjection("guests"),
  "credentials": inventoryProjection("credentials")
}
