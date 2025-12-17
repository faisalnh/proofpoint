import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import bcrypt from "bcryptjs";
import {
  PrismaClient,
  Role,
  SubmissionStatus,
  ScoreKind,
} from "@prisma/client";

const databaseUrl = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const adapter = new PrismaLibSql({ url: databaseUrl });

const prisma = new PrismaClient({ adapter });

const sections = [
  {
    title: "I. COMPONENT TASK",
    indicators: [
      { code: "CT-1", label: "Quality of deliverables", weight: 0.3 },
      { code: "CT-2", label: "Timeliness", weight: 0.2 },
    ],
  },
  {
    title: "II. STRUCTURES",
    indicators: [
      { code: "ST-1", label: "Process adherence", weight: 0.25 },
      { code: "ST-2", label: "Collaboration & handoffs", weight: 0.25 },
    ],
  },
];

async function main() {
  await prisma.evidence.deleteMany();
  await prisma.score.deleteMany();
  await prisma.submission.deleteMany();
  await prisma.rubricTemplate.deleteMany();
  await prisma.user.deleteMany();

  const director = await prisma.user.create({
    data: {
      email: "director@example.com",
      passwordHash: await bcrypt.hash("password123", 10),
      name: "Dana Director",
      title: "Director",
      department: "Operations",
      role: Role.DIRECTOR,
    },
  });

  const manager = await prisma.user.create({
    data: {
      email: "manager@example.com",
      passwordHash: await bcrypt.hash("password123", 10),
      name: "Manny Manager",
      title: "Manager",
      department: "Operations",
      role: Role.MANAGER,
      managerId: director.id,
    },
  });

  const staff = await prisma.user.create({
    data: {
      email: "staff@example.com",
      passwordHash: await bcrypt.hash("password123", 10),
      name: "Sam Staff",
      title: "Support Specialist",
      department: "Operations",
      role: Role.STAFF,
      managerId: manager.id,
    },
  });

  const template = await prisma.rubricTemplate.create({
    data: {
      name: "Ops Template v1",
      role: Role.STAFF,
      sections,
      version: 1,
      isActive: true,
      createdById: director.id,
    },
  });

  const submission = await prisma.submission.create({
    data: {
      ownerId: staff.id,
      managerId: manager.id,
      directorId: director.id,
      rubricTemplateId: template.id,
      status: SubmissionStatus.SUBMITTED,
      submittedAt: new Date(),
      scores: {
        create: sections.flatMap((section) =>
          section.indicators.map((indicator) => ({
            kind: ScoreKind.SELF,
            sectionTitle: section.title,
            indicatorCode: indicator.code,
            indicatorLabel: indicator.label,
            value: 3,
            evidences: {
              create:
                indicator.code === "CT-1"
                  ? [
                      {
                        description: "Attached portfolio of deliverables",
                        url: "https://example.com/work",
                      },
                    ]
                  : [],
            },
          })),
        ),
      },
    },
  });

  console.log("Seeded users:", {
    staff: staff.email,
    manager: manager.email,
    director: director.email,
  });
  console.log("Seeded rubric template:", template.name);
  console.log("Created submission:", submission.id);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
