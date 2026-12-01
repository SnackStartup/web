import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../client'
import { apiAdminInvalidatePlaceQueries } from './invalidate-place-queries'
import type { ApiAdminMenuImage } from './types'

export const useApiAdminMenuReorderMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      placeId,
      imageIds,
    }: {
      placeId: string
      imageIds: string[]
    }) => {
      const { data } = await apiClient.put<ApiAdminMenuImage[]>(
        `/admin/places/${placeId}/menu/order`,
        { ids: imageIds },
      )
      return data
    },
    onSuccess: async (_images, { placeId }) => {
      await apiAdminInvalidatePlaceQueries(queryClient, placeId)
    },
  })
}
