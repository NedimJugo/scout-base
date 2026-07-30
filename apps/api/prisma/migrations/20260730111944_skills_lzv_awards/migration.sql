-- CreateTable
CREATE TABLE "skills" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "category" VARCHAR(60),
    "description" VARCHAR(500),
    "icon" VARCHAR(30) NOT NULL DEFAULT 'compass',
    "color" VARCHAR(7) NOT NULL DEFAULT '#4B6B4F',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_skills" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "achieved_date" DATE NOT NULL,
    "confirmed_by" VARCHAR(100),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progression_levels" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "order" INTEGER NOT NULL,
    "category" VARCHAR(60),
    "color" VARCHAR(7) NOT NULL DEFAULT '#C2562B',
    "description" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "progression_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_progression" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "level_id" UUID NOT NULL,
    "achieved_date" DATE NOT NULL,
    "is_override" BOOLEAN NOT NULL DEFAULT false,
    "override_reason" VARCHAR(300),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_progression_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "awards" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "color" VARCHAR(7) NOT NULL DEFAULT '#B5832A',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_awards" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "award_id" UUID NOT NULL,
    "awarded_date" DATE NOT NULL,
    "justification" VARCHAR(1000),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_awards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "skills_name_key" ON "skills"("name");

-- CreateIndex
CREATE UNIQUE INDEX "member_skills_member_id_skill_id_key" ON "member_skills"("member_id", "skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "progression_levels_name_key" ON "progression_levels"("name");

-- CreateIndex
CREATE UNIQUE INDEX "progression_levels_order_key" ON "progression_levels"("order");

-- CreateIndex
CREATE UNIQUE INDEX "member_progression_member_id_level_id_key" ON "member_progression"("member_id", "level_id");

-- CreateIndex
CREATE UNIQUE INDEX "awards_name_key" ON "awards"("name");

-- CreateIndex
CREATE UNIQUE INDEX "member_awards_member_id_award_id_key" ON "member_awards"("member_id", "award_id");

-- AddForeignKey
ALTER TABLE "member_skills" ADD CONSTRAINT "member_skills_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_skills" ADD CONSTRAINT "member_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_progression" ADD CONSTRAINT "member_progression_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_progression" ADD CONSTRAINT "member_progression_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "progression_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_awards" ADD CONSTRAINT "member_awards_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_awards" ADD CONSTRAINT "member_awards_award_id_fkey" FOREIGN KEY ("award_id") REFERENCES "awards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

