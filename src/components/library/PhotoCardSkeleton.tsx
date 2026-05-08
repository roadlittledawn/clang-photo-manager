import skeletonStyles from './PhotoCardSkeleton.module.css'

export default function PhotoCardSkeleton() {
  return <div className={skeletonStyles.card} aria-hidden="true" />
}
