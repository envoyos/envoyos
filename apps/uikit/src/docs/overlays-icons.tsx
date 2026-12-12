import {
  ArchiveIcon,
  CopyIcon,
  ExternalLinkIcon,
  LockIcon,
  PauseIcon,
  PlusIcon,
  QrCodeIcon,
  SettingsIcon,
  Share2Icon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon
} from "@envoyos/ui/icons"

/** Icon elements as module constants, so passing them as props doesn't create new JSX each render. */
export const ICONS = {
  plus: <PlusIcon aria-hidden="true" />,
  copy: <CopyIcon aria-hidden="true" />,
  external: <ExternalLinkIcon aria-hidden="true" />,
  archive: <ArchiveIcon aria-hidden="true" />,
  settings: <SettingsIcon aria-hidden="true" />,
  invite: <UserPlusIcon aria-hidden="true" />,
  pause: <PauseIcon aria-hidden="true" />,
  lock: <LockIcon aria-hidden="true" />,
  share: <Share2Icon aria-hidden="true" />,
  qr: <QrCodeIcon aria-hidden="true" />,
  trash: <Trash2Icon aria-hidden="true" />,
  users: <UsersIcon aria-hidden="true" />
} as const
