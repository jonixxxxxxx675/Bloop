import { sqliteTable, integer, text, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
export const profiles = sqliteTable('profiles', {
  owner: text('owner').primaryKey(),
  alias: text('alias').notNull(),
  avatar: text('avatar').notNull().default('lychee'),
  favorites: text('favorites').notNull().default('[]'),
  created: integer('created').notNull()
});
export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull().references(() => profiles.owner),
  request: text('request').notNull(),
  created: integer('created').notNull(),
  total: integer('total').notNull(),
  cups: integer('cups'),
  discount: integer('discount').notNull().default(0),
  method: text('method'),
  stage: integer('stage'),
  items: text('items').notNull()
}, table => [
  uniqueIndex('order_once').on(table.owner, table.request),
  index('order_queue').on(table.created,table.id),
  index('order_history').on(table.owner, table.created)
]);
export const menu = sqliteTable('menu', {
  id: text('id').primaryKey(),
  price: integer('price').notNull(),
  available: integer('available').notNull(),
  revision: integer('revision').notNull()
});
