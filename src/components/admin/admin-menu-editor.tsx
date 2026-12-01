import { useState } from 'react'
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react'
import { useApiAdminMenuImageDeleteMutation } from '#/api/admin/use-menu-image-delete-mutation'
import { useApiAdminMenuImagesUploadMutation } from '#/api/admin/use-menu-images-upload-mutation'
import { useApiAdminMenuReorderMutation } from '#/api/admin/use-menu-reorder-mutation'
import type { ApiAdminMenuImage, ApiAdminPlace } from '#/api/admin/types'
import { AdminConfirmDialog } from '#/components/admin/admin-confirm-dialog'
import { Button } from '#/components/ui/button'
import { FileUpload, FileUploadTrigger } from '#/components/ui/file-upload'
import { Spinner } from '#/components/ui/spinner'

// Mirrors place_assets.MAX_MENU on the backend.
const MENU_LIMIT = 8

export type AdminMenuEditorProps = {
  place: ApiAdminPlace
  onPreview: (url: string) => void
}

export const AdminMenuEditor: React.FC<AdminMenuEditorProps> = ({
  place,
  onPreview,
}) => {
  const apiAdminMenuImagesUploadMutation = useApiAdminMenuImagesUploadMutation()
  const apiAdminMenuImageDeleteMutation = useApiAdminMenuImageDeleteMutation()
  const apiAdminMenuReorderMutation = useApiAdminMenuReorderMutation()
  const [imageToDelete, setImageToDelete] = useState<ApiAdminMenuImage | null>(
    null,
  )

  const isPending =
    apiAdminMenuImagesUploadMutation.isPending ||
    apiAdminMenuImageDeleteMutation.isPending ||
    apiAdminMenuReorderMutation.isPending
  const isFull = place.menu.length >= MENU_LIMIT

  const move = (from: number, to: number) => {
    const imageIds = place.menu.map((image) => image.id)
    if (to < 0 || to >= imageIds.length) return
    const [moved] = imageIds.splice(from, 1)
    imageIds.splice(to, 0, moved)
    apiAdminMenuReorderMutation.mutate({ placeId: place.id, imageIds })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Menu</h2>
          <p className="text-sm text-muted-foreground">
            Photos of the menu, in the order the guest turns the pages. Guests
            open them from the place page.
          </p>
        </div>
        <FileUpload
          accept="image/*"
          multiple
          maxFiles={MENU_LIMIT - place.menu.length}
          onAccept={(files) => {
            apiAdminMenuImagesUploadMutation.mutate({
              placeId: place.id,
              files,
            })
          }}
        >
          <FileUploadTrigger asChild>
            <Button variant="outline" size="sm" disabled={isPending || isFull}>
              {apiAdminMenuImagesUploadMutation.isPending && <Spinner />}
              Add page
            </Button>
          </FileUploadTrigger>
        </FileUpload>
      </div>

      <span className="text-sm font-medium">
        Pages ({place.menu.length}/{MENU_LIMIT})
      </span>

      {place.menu.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No menu photos yet. The menu button stays hidden on the place page
          until at least one is added.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {place.menu.map((image, index) => (
            <div key={image.id} className="flex flex-col gap-1">
              <button
                type="button"
                title="Click to enlarge"
                onClick={() => onPreview(image.url || image.preview_url)}
                className="cursor-pointer overflow-hidden rounded-md border"
              >
                <img
                  src={image.preview_url}
                  alt=""
                  className="aspect-[3/4] w-full rounded-md object-contain"
                />
              </button>
              <div className="flex items-stretch gap-1">
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="flex-1"
                  aria-label="Move earlier"
                  disabled={isPending || index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowLeft />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="flex-1 text-destructive"
                  aria-label="Delete page"
                  disabled={isPending}
                  onClick={() => setImageToDelete(image)}
                >
                  <Trash2 />
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="flex-1"
                  aria-label="Move later"
                  disabled={isPending || index === place.menu.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowRight />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AdminConfirmDialog
        open={Boolean(imageToDelete)}
        title="Delete this menu page?"
        description="It disappears from the guest page right away."
        confirmLabel="Delete page"
        isPending={apiAdminMenuImageDeleteMutation.isPending}
        onConfirm={() => {
          if (!imageToDelete) return
          apiAdminMenuImageDeleteMutation.mutate(
            { placeId: place.id, imageId: imageToDelete.id },
            { onSuccess: () => setImageToDelete(null) },
          )
        }}
        onOpenChange={(open) => {
          if (!open) setImageToDelete(null)
        }}
      />
    </div>
  )
}
