import Link from 'next/link'
import UploadDropzone from '@/components/upload/UploadDropzone'
import styles from './page.module.css'

export const metadata = { title: 'Upload — clang-photo-manager' }

export default function UploadPage() {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Link href="/" className={styles.back}>← Library</Link>
        <h1 className={styles.title}>Upload</h1>
      </div>
      <UploadDropzone />
    </div>
  )
}
