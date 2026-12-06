import type { ItemTemplate } from "@/db/schema";
import { itemTemplatesTable } from "@/db/schema";
import { toLiveListResult, toQueryState } from "@/hooks/queryState";
import type { LiveListResult, QueryState } from "@/hooks/queryState";
import { useWatchedQuery } from "@/hooks/useWatchedQuery";
import { asc, eq, sql } from "drizzle-orm";

const EMPTY_TEMPLATES: ItemTemplate[] = [];

export const useItemTemplates = (): LiveListResult<ItemTemplate> => {
  const query = useWatchedQuery({
    tables: ["item_templates"],
    queryFn: (db) =>
      db.query.itemTemplatesTable.findMany({
        orderBy: [
          asc(sql`lower(${itemTemplatesTable.name})`),
          asc(itemTemplatesTable.template_id),
        ],
      }),
    initialData: EMPTY_TEMPLATES,
    deps: [],
  });

  return toLiveListResult(query);
};

export const useItemTemplate = (
  templateId: number,
): QueryState<ItemTemplate> => {
  const query = useWatchedQuery<ItemTemplate | undefined>({
    tables: ["item_templates"],
    queryFn: (db) =>
      db.query.itemTemplatesTable.findFirst({
        where: eq(itemTemplatesTable.template_id, templateId),
      }),
    initialData: undefined,
    deps: [templateId],
  });

  return toQueryState<ItemTemplate>(
    query,
    (row) => row.template_id === templateId,
  );
};
