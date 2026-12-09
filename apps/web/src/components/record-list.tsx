import type { ReactNode } from 'react';
import { Card, DataTable, EmptyState, PageHeader } from './ui';

export function RecordList({
  eyebrow,
  title,
  description,
  columns,
  rows,
}: {
  eyebrow: string;
  title: string;
  description: string;
  columns: string[];
  rows: ReactNode[][];
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      {rows.length === 0 ? (
        <EmptyState
          title="Nothing here yet"
          body="Seed data or a live event will show up in this list."
        />
      ) : (
        <Card>
          <DataTable columns={columns} rows={rows} />
        </Card>
      )}
    </>
  );
}
