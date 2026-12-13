"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({
  page,
  size,
  total,
  label,
  unit,
  onPage,
}: {
  page: number;
  size: number;
  total: number;
  label: string;
  unit?: string;
  onPage: (page: number) => void;
}) {
  if (total <= size) return null;
  const count = Math.ceil(total / size);
  const start = Math.max(0, Math.min(page - 1, count - 3));
  const end = Math.min(count - 1, start + 2);
  const numbers =
    count <= 7
      ? Array.from({ length: count }, (_, i) => i)
      : [
          ...new Set([
            0,
            ...Array.from({ length: end - start + 1 }, (_, i) => start + i),
            count - 1,
          ]),
        ].sort((a, b) => a - b);
  return (
    <nav className="list-pagination" aria-label={label}>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-arrow"
          aria-label="Previous"
          title="Previous page"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <ol className="pagination-numbers">
          {numbers.flatMap((number, index) => [
            ...(index && number - numbers[index - 1] > 1
              ? [
                  <li
                    className="pagination-ellipsis"
                    key={`gap-${number}`}
                    aria-hidden="true"
                  >
                    …
                  </li>,
                ]
              : []),
            <li
              key={number}
              className={
                number < start || number > end ? "pagination-edge" : undefined
              }
            >
              <button
                type="button"
                aria-label={`Page ${number + 1}`}
                aria-current={number === page ? "page" : undefined}
                onClick={() => onPage(number)}
              >
                {number + 1}
              </button>
            </li>,
          ])}
        </ol>
        <button
          type="button"
          className="pagination-arrow"
          aria-label="Next"
          title="Next page"
          disabled={page === count - 1}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <span role="status">
        {page * size + 1}–{Math.min(total, (page + 1) * size)} of {total}
        {unit && ` ${unit}`}
      </span>
    </nav>
  );
}
