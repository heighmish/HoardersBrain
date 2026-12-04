import { useDatabase } from "@/db/DatabaseProvider";
import type { ItemTemplate } from "@/db/schema";
import { itemTemplatesTable } from "@/db/schema";
import { toLiveListResult, toQueryState } from "@/hooks/queryState";
import type { LiveListResult, QueryState } from "@/hooks/queryState";
import { asc, eq, sql } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

export const useItemTemplates = (): LiveListResult<ItemTemplate> => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.itemTemplatesTable.findMany({
      orderBy: [
        asc(sql`lower(${itemTemplatesTable.name})`),
        asc(itemTemplatesTable.template_id),
      ],
    }),
    [],
  );

  return toLiveListResult(query);
};

export const useItemTemplate = (
  templateId: number,
): QueryState<ItemTemplate> => {
  const db = useDatabase();
  const query = useLiveQuery(
    db.query.itemTemplatesTable.findFirst({
      where: eq(itemTemplatesTable.template_id, templateId),
    }),
    [templateId],
  );

  return toQueryState(query, (row) => row.template_id === templateId);
};
