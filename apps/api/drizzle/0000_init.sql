CREATE TABLE "auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(20) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"new_email" varchar(254),
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_auth_tokens_type" CHECK (type IN ('VERIFY_EMAIL','RESET_PASSWORD','CHANGE_EMAIL')),
	CONSTRAINT "ck_auth_tokens_new_email" CHECK ((type = 'CHANGE_EMAIL') = (new_email IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "food_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"log_date" date NOT NULL,
	"meal" varchar(10) NOT NULL,
	"entry_type" varchar(10) NOT NULL,
	"food_id" uuid,
	"name" varchar(100) NOT NULL,
	"base_unit" varchar(2),
	"calories_100" numeric(9, 2),
	"protein_100" numeric(9, 2),
	"carbs_100" numeric(9, 2),
	"fat_100" numeric(9, 2),
	"piece_size" numeric(9, 2),
	"piece_label" varchar(30),
	"serving_size" numeric(9, 2),
	"quantity" numeric(9, 3),
	"unit" varchar(10),
	"base_amount" numeric(9, 2),
	"calories" numeric(9, 2) NOT NULL,
	"protein" numeric(9, 2) NOT NULL,
	"carbs" numeric(9, 2) NOT NULL,
	"fat" numeric(9, 2) NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_entries_log_date" CHECK (log_date >= DATE '2000-01-01'),
	CONSTRAINT "ck_entries_meal" CHECK (meal IN ('BREAKFAST','LUNCH','DINNER','SNACKS')),
	CONSTRAINT "ck_entries_entry_type" CHECK (entry_type IN ('FOOD','RECIPE','QUICK')),
	CONSTRAINT "ck_entries_base_unit" CHECK (base_unit IN ('g','ml')),
	CONSTRAINT "ck_entries_quantity" CHECK (quantity > 0),
	CONSTRAINT "ck_entries_unit" CHECK (unit IN ('g','ml','piece','serving')),
	CONSTRAINT "ck_entries_base_amount" CHECK (base_amount <= 100000),
	CONSTRAINT "ck_entries_calories" CHECK (calories >= 0),
	CONSTRAINT "ck_entries_protein" CHECK (protein >= 0),
	CONSTRAINT "ck_entries_carbs" CHECK (carbs >= 0),
	CONSTRAINT "ck_entries_fat" CHECK (fat >= 0),
	CONSTRAINT "ck_entries_food" CHECK (entry_type <> 'FOOD' OR (
        base_unit IS NOT NULL AND calories_100 IS NOT NULL AND protein_100 IS NOT NULL
        AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL AND serving_size IS NULL
        AND quantity IS NOT NULL AND base_amount IS NOT NULL
        AND (unit = base_unit OR (unit = 'piece' AND piece_size IS NOT NULL)))),
	CONSTRAINT "ck_entries_recipe" CHECK (entry_type <> 'RECIPE' OR (
        base_unit = 'g' AND calories_100 IS NOT NULL AND protein_100 IS NOT NULL
        AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL AND serving_size IS NOT NULL
        AND piece_size IS NULL AND piece_label IS NULL
        AND quantity IS NOT NULL AND base_amount IS NOT NULL AND unit IN ('g','serving'))),
	CONSTRAINT "ck_entries_quick" CHECK (entry_type <> 'QUICK' OR (
        food_id IS NULL AND base_unit IS NULL AND calories_100 IS NULL AND protein_100 IS NULL
        AND carbs_100 IS NULL AND fat_100 IS NULL AND piece_size IS NULL AND piece_label IS NULL
        AND serving_size IS NULL AND quantity IS NULL AND unit IS NULL AND base_amount IS NULL))
);
--> statement-breakpoint
CREATE TABLE "foods" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"name" varchar(100) NOT NULL,
	"note" varchar(200),
	"base_unit" varchar(2) NOT NULL,
	"calories_100" numeric(9, 2),
	"protein_100" numeric(9, 2),
	"carbs_100" numeric(9, 2),
	"fat_100" numeric(9, 2),
	"piece_size" numeric(9, 2),
	"piece_label" varchar(30),
	"default_unit" varchar(10) NOT NULL,
	"cooked_weight_g" numeric(9, 2),
	"servings" numeric(6, 2),
	"last_used_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_foods_kind" CHECK (kind IN ('FOOD','RECIPE')),
	CONSTRAINT "ck_foods_base_unit" CHECK (base_unit IN ('g','ml')),
	CONSTRAINT "ck_foods_calories_100" CHECK (calories_100 BETWEEN 0 AND 1000),
	CONSTRAINT "ck_foods_protein_100" CHECK (protein_100 BETWEEN 0 AND 200),
	CONSTRAINT "ck_foods_carbs_100" CHECK (carbs_100 BETWEEN 0 AND 200),
	CONSTRAINT "ck_foods_fat_100" CHECK (fat_100 BETWEEN 0 AND 200),
	CONSTRAINT "ck_foods_piece_size" CHECK (piece_size > 0 AND piece_size <= 10000),
	CONSTRAINT "ck_foods_default_unit" CHECK (default_unit IN ('g','ml','piece','serving')),
	CONSTRAINT "ck_foods_cooked_weight" CHECK (cooked_weight_g > 0 AND cooked_weight_g <= 100000),
	CONSTRAINT "ck_foods_servings" CHECK (servings > 0 AND servings <= 100),
	CONSTRAINT "ck_foods_food_shape" CHECK (kind = 'RECIPE' OR (
        calories_100 IS NOT NULL AND protein_100 IS NOT NULL AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL
        AND cooked_weight_g IS NULL AND servings IS NULL
        AND (default_unit = base_unit OR (default_unit = 'piece' AND piece_size IS NOT NULL)))),
	CONSTRAINT "ck_foods_recipe_shape" CHECK (kind = 'FOOD' OR (
        base_unit = 'g' AND servings IS NOT NULL
        AND calories_100 IS NULL AND protein_100 IS NULL AND carbs_100 IS NULL AND fat_100 IS NULL
        AND piece_size IS NULL AND piece_label IS NULL
        AND default_unit IN ('g','serving'))),
	CONSTRAINT "ck_foods_piece_label" CHECK (piece_label IS NULL OR piece_size IS NOT NULL),
	CONSTRAINT "ck_foods_macro_sum" CHECK (kind = 'RECIPE' OR base_unit = 'ml' OR protein_100 + carbs_100 + fat_100 <= 101)
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" uuid NOT NULL,
	"effective_from" date NOT NULL,
	"calories" integer NOT NULL,
	"protein" integer NOT NULL,
	"carbs" integer NOT NULL,
	"fat" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_goals_user_effective_from" UNIQUE("user_id","effective_from"),
	CONSTRAINT "ck_goals_effective_from" CHECK (effective_from >= DATE '2000-01-01'),
	CONSTRAINT "ck_goals_calories" CHECK (calories BETWEEN 500 AND 10000),
	CONSTRAINT "ck_goals_protein" CHECK (protein BETWEEN 0 AND 1000),
	CONSTRAINT "ck_goals_carbs" CHECK (carbs BETWEEN 0 AND 2000),
	CONSTRAINT "ck_goals_fat" CHECK (fat BETWEEN 0 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"recipe_id" uuid NOT NULL,
	"food_id" uuid NOT NULL,
	"quantity" numeric(9, 3) NOT NULL,
	"unit" varchar(10) NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "ux_recipe_ingredients_position" UNIQUE("recipe_id","position"),
	CONSTRAINT "ck_recipe_ingredients_quantity" CHECK (quantity > 0),
	CONSTRAINT "ck_recipe_ingredients_unit" CHECK (unit IN ('g','ml','piece'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"email" varchar(254) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"display_name" varchar(60) NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_entries" ADD CONSTRAINT "food_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_entries" ADD CONSTRAINT "food_entries_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "foods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_foods_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_food_id_foods_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_auth_tokens_hash" ON "auth_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "ix_auth_tokens_user_type" ON "auth_tokens" USING btree ("user_id","type");--> statement-breakpoint
CREATE INDEX "ix_entries_user_date" ON "food_entries" USING btree ("user_id","log_date");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_foods_user_name_active" ON "foods" USING btree ("user_id",lower("name")) WHERE archived_at IS NULL;--> statement-breakpoint
CREATE INDEX "ix_foods_user_recent" ON "foods" USING btree ("user_id","last_used_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ix_recipe_ingredients_food" ON "recipe_ingredients" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "ix_sessions_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ix_sessions_expires" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_users_email" ON "users" USING btree (lower("email"));