import TopBar from '@/components/layout/TopBar'
import LibraryView from '@/components/library/LibraryView'

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      <LibraryView />
      {children}
    </>
  )
}
