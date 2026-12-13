// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_unusual_paladin.sql';
import m0001 from './0001_nervous_sabretooth.sql';
import m0002 from './0002_cloudy_monster_badoon.sql';
import m0003 from './0003_on_person_not_fixed.sql';
import m0004 from './0004_add_item_tags_and_value.sql';
import m0005 from './0005_drop_item_type.sql';
import m0006 from './0006_enrich_ledger.sql';
import m0007 from './0007_add_item_templates.sql';
import m0008 from './0008_currency_definitions.sql';
import m0009 from './0009_currency_unit_values.sql';
import m0010 from './0010_drop_value_in_gold.sql';
import m0011 from './0011_configurable_encumbrance.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010,
m0011
    }
  }
  