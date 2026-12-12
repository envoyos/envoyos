// Two distinct public, user-verified "none" attestations for auth.envoyos.localhost.
const attestations = [
  {
    id: "kz3VVPlGIPbbsg05l8r6Lw",
    attestationObject:
      "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YViU7lMmvQnSySlKUl7bm1P4oa7VNNtje_OHWQSATKXmYopFAAAAAAAAAAAAAAAAAAAAAAAAAAAAEJM91VT5RiD227INOZfK-i-lAQIDJiABIVgg-qg-9dv_UH7Z_R2y66gvPoBXz1Hx7FHepKgGsCa1XQwiWCAL7ffM_2KwWMRYkNuTRebJi6pbBgeRpBM8SHdMyrb2Kg"
  },
  {
    id: "BlbweVw5jNAcjAcK0Dv1Eg",
    attestationObject:
      "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YViU7lMmvQnSySlKUl7bm1P4oa7VNNtje_OHWQSATKXmYopFAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAZW8HlcOYzQHIwHCtA79RKlAQIDJiABIVggptTrOvKa1smtwkN6UYp2VIE19e7tbganc4Isy-IyvOMiWCDmGuy0E3mj6T5avyW1xbUmvzIl8HTWwQKq1NEHe0I1oA"
  }
]

export const enrollment = (index: 0 | 1, challenge: string, origin: string) => {
  const { attestationObject, id } = attestations[index]
  const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin })).toString(
    "base64url"
  )
  return {
    challenge,
    credential: { type: "public-key", id, rawId: id, response: { attestationObject, clientDataJSON } }
  }
}
