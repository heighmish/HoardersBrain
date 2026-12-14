import type { ItemTemplate } from "@/db/schema";
import { itemTemplatesTable } from "@/db/schema";
import type { LiveListResult, QueryState } from "@/hooks/queryState";
import { useWatchedList, useWatchedRow } from "@/hooks/useWatchedQuery";
import { asc, eq, sql } from "drizzle-orm";

export const useItemTemplates = (): LiveListResult<ItemTemplate> =>
  useWatchedList({
    tables: ["item_templates"],
    queryFn: (db) =>
      db.query.itemTemplatesTable.findMany({
        orderBy: [
          asc(sql`lower(${itemTemplatesTable.name})`),
          asc(itemTemplatesTable.template_id),
        ],
      }),
  });

export const useItemTemplate = (templateId: number): QueryState<ItemTemplate> =>
  useWatchedRow<ItemTemplate>({
    tables: ["item_templates"],
    id: templateId,
    queryFn: (db) =>
      db.query.itemTemplatesTable.findFirst({
        where: eq(itemTemplatesTable.template_id, templateId),
      }),
    idOf: (row) => row.template_id,
  });
