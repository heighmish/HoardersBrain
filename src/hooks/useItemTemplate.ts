import { useDatabase } from "@/db/DatabaseProvider";
import type { ItemTemplate } from "@/db/schema";
import { itemTemplatesTable } from "@/db/schema";
import { toQueryState } from "@/hooks/queryState";
import type { QueryState } from "@/hooks/queryState";
import { eq } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";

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
