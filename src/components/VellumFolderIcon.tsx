export function VellumFolderIcon({
  size = 16,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <img
      className={`vellum-folder-icon ${className}`.trim()}
      src="/file_manager_icon.svg"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
    />
  )
}
