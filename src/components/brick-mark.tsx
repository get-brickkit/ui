/** The mark of Brick, as in `public/brand/logo.svg`, in the colour of the text. */
export function BrickMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="183 150 888 923"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M870 412 L869 697 L739 771 L916 877 L1071 788 L1070 527 Z" />
      <path d="M626 150 L183 403 L183 722 L372 846 L372 514 L626 371 L627 505 L410 629 L410 842 L783 1073 L920 995 L919 902 L470 633 L630 540 L830 658 L830 266 Z" />
    </svg>
  );
}

/** The badge of everything in the Brick family. */
export function BuiltWith() {
  return (
    <a
      href="https://www.brickkit.dev"
      target="_blank"
      rel="noopener"
      className="built-with"
    >
      <BrickMark className="h-[19px] w-[18px]" />
      Built with Brickkit
    </a>
  );
}
