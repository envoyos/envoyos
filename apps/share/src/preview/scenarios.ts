/**
 * The Share preview's scenarios, kept apart from the preview so the live page can check for one without loading it.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Available states in the preview panel.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  share: "Passphrase",
  file: "Download",
  text: "Text preview",
  document: "Document review",
  collection: "Collection",
  drop: "Upload file",
  uploading: "Upload progress",
  unscannable: "File too large to scan",
  upload: "Send text",
  empty: "Empty collection",
  expired: "Expired link",
  retry: "Access check"
} as const
