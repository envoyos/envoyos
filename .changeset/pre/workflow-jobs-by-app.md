---
"@envoyos/api": patch
---

`GET /system/jobs` lists every active app's declared jobs next to Core's, each with the `app` that declares it, one job is now read at `/system/jobs/:app/:name`, and `GET /system/runs?status=unfinished` pages only the runs that have not finished.
