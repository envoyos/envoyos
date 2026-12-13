# File processing

Run `node --conditions=envoyos-source apps/server/src/Operator.ts processing --help` from the repository root. The same commands work with the compiled operator. The functions in `apps/server/src/modules/processing` accept bytes from a worker after it checks access.

| Command arguments                    | Environment                  | Behavior                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `thumbnail input output.png`         | `ENVOYOS_MEDIA_PROVIDER`     | `sharp` by default, `ffmpeg` for video frames, `remote` or `cloudflare`. Fits a PNG inside 512 px.                                                                                        |
| `pdf input.pdf output.png`           | `ENVOYOS_PDF_PROVIDER`       | `local` uses pdftoppm. `external` uses a worker. Fits page one inside 1600 px.                                                                                                            |
| `scan input`                         | `ENVOYOS_SCAN_PROVIDER`      | `clamav` uses clamscan. `managed` requires a worker verdict. Treat any failure as unavailable for publication.                                                                            |
| `ocr input --app tide --profile ocr` | `ENVOYOS_OCR_PROVIDER`       | `tesseract` by default, `google` with `ENVOYOS_GOOGLE_VISION_KEY`, or `intelligence` with a vision profile authorized for confidential content. This command uses the installation owner. |
| `public-url URL`                     | `ENVOYOS_CDN_PROVIDER`       | `direct` keeps the original URL. `cloudflare` and `self-hosted` use an HTTPS `ENVOYOS_CDN_ORIGIN` that serves the same paths. Only pass published assets.                                 |
| `geocode ADDRESS`                    | `ENVOYOS_GEOCODING_PROVIDER` | Choose `google` with `ENVOYOS_GOOGLE_MAPS_KEY`, `mapbox` with `ENVOYOS_MAPBOX_TOKEN`, or `nominatim` with `ENVOYOS_NOMINATIM_URL` and `ENVOYOS_NOMINATIM_USER_AGENT`.                     |

Install the binaries for your local providers and keep ClamAV definitions current. Run untrusted files in an isolated worker with resource limits. Input and worker responses are bounded at 16 MiB. Scanning is a separate operation. Call it before processing or publishing uploads. These commands do not automatically intercept uploads.

Remote providers receive file bytes. Set `ENVOYOS_PROCESSING_URL` to an HTTPS base URL and `ENVOYOS_PROCESSING_TOKEN` to a bearer token. Workers accept a binary POST to `/thumbnail`, `/pdf` or `/scan`. Return an image for rendering and `{"clean":true}` or `{"clean":false}` for scanning. Loopback HTTP is available for local testing.

For [Cloudflare Images](https://developers.cloudflare.com/images/transform-images/bindings/), set `ENVOYOS_CLOUDFLARE_IMAGES_URL` and `ENVOYOS_CLOUDFLARE_IMAGES_TOKEN` to an authenticated Worker endpoint. It should feed the POST body to the Images binding and return the transformed image bytes. The adapter does not upload originals to hosted storage.
