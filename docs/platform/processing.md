# Scan and process files

Decide which providers may receive private files before enabling scanning, previews or text extraction. For size limits and retention, see [object storage](storage.md).

## Automatic processing

Enable each operation on the server. Remote scanners also receive files submitted through drops.

- Set `SCAN_PROVIDER=managed` or `clamav` to require clearance before publishing shared uploads or writing native application objects. Unset, empty and `off` disable scanning. Infected transfers return `Rejected`. Empty uploads pass without a scan. Uploads over 16 MiB cannot be scanned and return `Unscannable` with status 413, and the upload fails. Scanner outages, a missing `clamscan` and unknown values leave transfers pending for retry. The scanner accepts up to 16 MiB.
- Set `UPLOAD_PREVIEWS=true` to generate a PNG for supported images, the first PDF page or a video frame with FFmpeg. Set `UPLOAD_OCR=true` to extract text from images and the first PDF page. Intelligence uses the app's `ocr` profile unless `UPLOAD_OCR_PROFILE` overrides it.
- Conversion runs on owner uploads up to 16 MiB. A file the processor cannot read, or a disabled or missing processor, publishes the original without that output. Only an outage keeps the upload pending. Drops and existing derivatives skip conversion. The server publishes the original and outputs together within the app quota. Generated files expire and delete with their source. Sharing a collection does not share the outputs automatically.
- Use `CDN_PROVIDER` with `public-url` for unsigned public paths. For static page icons and social images, set [branding URLs](../operations/installation.md#configure-the-installation). Keep private files and signed URLs on their original hosts.

## Installed app jobs

The API runs up to four installed file jobs at once per process. A busy process returns `retry` without using an attempt. Repeat the same request with backoff. Wait at least one second after a retry response. Earlier calls return the current receipt without starting another attempt. A failed, timed out or interrupted attempt also returns `retry`. The fifth such attempt returns `rejected`. A job runs outside the authorization transaction. Each attempt times out after ten minutes. If a process stops unexpectedly, the same request can reclaim its lease after eleven minutes. A superseded attempt cannot publish an output. A disabled provider, a missing executable, missing provider settings and unreadable input return `rejected`. A rejected job stays rejected for that file version and provider. A scan job with scanning disabled records the `off` implementation and never succeeds. A read that does not match the stored size and checksum counts as a failed attempt and never deletes the file. OCR on a PDF first renders page one with `PDF_PROVIDER`. Consent is required when either the OCR or the PDF provider is remote. Each job records its input size in bytes. Operations that read content accept up to 16 MiB. Published outputs count against the app’s storage quota. The platform does not measure external processing fees.

## Operator commands

Run `node --conditions=workspace-source apps/server/src/Operator.ts processing --help` from the repository root. The same commands work with the compiled operator. The functions in `apps/server/src/modules/processing` accept bytes from a worker after it checks access.

| Command arguments                      | Environment          | Behavior                                                                                                                                                                          |
| -------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `thumbnail input output.png`           | `MEDIA_PROVIDER`     | `sharp` by default, `ffmpeg` for video frames, `remote` or `cloudflare`. Fits a PNG inside 512 px.                                                                                |
| `pdf input.pdf output.png`             | `PDF_PROVIDER`       | `local` uses pdftoppm. `external` uses a worker. Fits page one inside 1600 px.                                                                                                    |
| `scan input`                           | `SCAN_PROVIDER`      | `clamav` uses clamscan. `managed` requires a worker verdict. Unset or `off` fails. Treat any failure as unavailable for publication.                                              |
| `ocr input --app studio --profile ocr` | `OCR_PROVIDER`       | `tesseract` by default, `google` with `GOOGLE_VISION_KEY`, or `intelligence` with a vision profile authorized for confidential content. This command uses the installation owner. |
| `public-url URL`                       | `CDN_PROVIDER`       | `direct` keeps the original URL. `cloudflare` and `self-hosted` use an HTTPS `CDN_ORIGIN` that serves the same paths. Only pass published assets.                                 |
| `geocode ADDRESS`                      | `GEOCODING_PROVIDER` | Choose `google` with `GOOGLE_MAPS_KEY`, `mapbox` with `MAPBOX_TOKEN`, or `nominatim` with `NOMINATIM_URL` and `NOMINATIM_USER_AGENT`. Unset or `off` fails as not configured.     |

The server image does not include `clamscan`, `tesseract`, `pdftoppm` or `ffmpeg`. Defaults that use them fail as not configured until you install them or choose a remote provider. Console shows missing default OCR and PDF tools as `Off` when unused. Explicitly selecting a missing local processor shows `Incomplete`. Upload previews require PDF rendering. Upload OCR requires both OCR and PDF rendering. Install the binaries for your local providers and keep ClamAV definitions current. Run untrusted files in an isolated worker with resource limits. Input and worker responses are bounded at 16 MiB. Run `scan` separately when processing local files through the CLI.

Remote providers receive file bytes. Set `PROCESSING_URL` to an HTTPS base URL and `PROCESSING_TOKEN` to a bearer token. Workers accept a binary POST to `/thumbnail`, `/pdf` or `/scan`. Return an image for rendering and `{"clean":true}` or `{"clean":false}` for scanning. Loopback HTTP is available for local testing.

For [Cloudflare Images](https://developers.cloudflare.com/images/transform-images/bindings/), set `CLOUDFLARE_IMAGES_URL` and `CLOUDFLARE_IMAGES_TOKEN` to an authenticated Worker endpoint. It should feed the POST body to the Images binding and return the transformed image bytes. The adapter does not upload originals to hosted storage.
