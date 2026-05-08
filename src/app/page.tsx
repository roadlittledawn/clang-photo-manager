import TopBar from '@/components/layout/TopBar'
import LibraryView from '@/components/library/LibraryView'

export const metadata = { title: 'Library — clang-photo-manager' }

export default function LibraryPage() {
  return (
    <>
      <TopBar />
      <LibraryView />
    </>
  )
}
