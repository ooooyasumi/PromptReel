import { relations } from "drizzle-orm/relations";
import { scripts, chatHistories } from "./schema";

export const chatHistoriesRelations = relations(chatHistories, ({one}) => ({
	script: one(scripts, {
		fields: [chatHistories.scriptId],
		references: [scripts.id]
	}),
}));

export const scriptsRelations = relations(scripts, ({many}) => ({
	chatHistories: many(chatHistories),
}));