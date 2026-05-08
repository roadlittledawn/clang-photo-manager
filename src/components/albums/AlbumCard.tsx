import Link from 'next/link'
import styles from './AlbumCard.module.css'

export interface AlbumSummary {
  _id: string
  name: string
  slug: string
  photoCount: number
  coverUrl: string | null
}

export default function AlbumCard({ album }: { album: AlbumSummary }) {
  return (
    <Link href={`/albums/${album._id}`} className={styles.card}>
      <div className={styles.cover}>
        {album.coverUrl ? (
          <img src={album.coverUrl} alt={album.name} loading="lazy" />
        ) : (
          <div className={styles.empty}>▣</div>
        )}
      </div>
      <div className={styles.info}>
        <div className={styles.name}>{album.name}</div>
        <div className={styles.count}>
          {album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}
        </div>
      </div>
    </Link>
  )
}
