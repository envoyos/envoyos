/**
 * Dialog example: a dialog presented as a bottom sheet, as small touch screens show it by default.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@envoyos/ui/dialog"
import { CopyIcon, LinkIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const LINK = "https://app.example.com/p/website"

/**
 * A dialog presented as a bottom sheet, as small touch screens show it by default.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AsSheet() {
  const copyLink = () =>
    navigator.clipboard.writeText(LINK).then(
      () => toast.success("Link copied", { description: "Anyone with the link can view Website." }),
      () => toast.error("Couldn't copy the link", { description: LINK })
    )

  return (
    <Dialog presentation="sheet">
      <DialogTrigger variant="outline">
        <LinkIcon aria-hidden="true" />
        Open as a sheet
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share Website</DialogTitle>
          <DialogDescription>Anyone with the link can view it.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose variant="primary" action={copyLink}>
            <CopyIcon aria-hidden="true" />
            Copy link
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
