import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../client'
import { apiAdminInvalidatePlaceQueries } from './invalidate-place-queries'
import type { ApiAdminMenuImage } from './types'

export const useApiAdminMenuImageDeleteMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      placeId,
      imageId,
    }: {
      placeId: string
      imageId: string
    }) => {
      const { data } = await apiClient.delete<ApiAdminMenuImage[]>(
        `/admin/places/${placeId}/menu/${imageId}`,
      )
      return data
    },
    onSuccess: async (_images, { placeId }) => {
      await apiAdminInvalidatePlaceQueries(queryClient, placeId)
    },
  })
}
