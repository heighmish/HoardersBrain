import { useDatabase } from "@/db/DatabaseProvider";
import type { ItemTemplate } from "@/db/schema";
import { itemTemplatesTable } from "@/db/schema";
import { toLiveListResult } from "@/hooks/queryState";
import type { LiveListResult } from "@/hooks/queryState";
import { asc, sql } from "drizzle-orm";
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
