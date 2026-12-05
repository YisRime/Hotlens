import { notFound } from 'next/navigation'

import type { BoardOrder } from '@hotlens/database'

import { BoardView } from '../../../components/board-view'

const SORT_ORDERS: readonly BoardOrder[] = ['time', 'heat']

export const dynamicParams = false

export function generateStaticParams(): { by: string }[] {
  return SORT_ORDERS.map((order) => ({ by: order }))
}

export default async function SortedBoardPage(props: { params: Promise<{ by: string }> }) {
  const { by } = await props.params

  if (!SORT_ORDERS.includes(by as BoardOrder)) {
    notFound()
  }

  return <BoardView order={by as BoardOrder} />
}
