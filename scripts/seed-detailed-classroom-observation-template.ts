import "dotenv/config";
import { randomUUID } from "crypto";
import { Pool } from "pg";

const TEMPLATE_NAME =
  "DETAILED CLASSROOM OBSERVATION This is the Detailed Classroom Observation.";
const SECTION_DESCRIPTION = "This is the Detailed Classroom Observation.";

const LIKERT = [
  "All of the time",
  "Most of the time",
  "Some of the time",
  "Never",
  "No opportunity to observe",
];
const FULL_PARTIAL = ["Full", "Partial", "Not in Place"];
const FULL_PARTIAL_OBSERVED = [
  "Full",
  "Partial",
  "Not in Place",
  "Not Observed",
];
const YES_NO_NA = ["Yes", "No", "N/A"];
const YES_NO_NOT_YET = ["Yes", "No", "Not Yet"];
const CONSISTENCY = ["Consistently", "Sometimes", "Rarely", "Not Observed"];

const sections = [
  {
    name: "Delivery of Instruction",
    options: LIKERT,
    indicators: [
      "Frequent Responses: Requests frequent responses from students, allowing rehearsal of content and checking for understanding.",
      "Limited Use of Volunteers: Avoids asking students to volunteer to answer questions.",
      "Proactive Handling of Inattentive Students: Avoids calling on inattentive students. Uses other methods to regain their attention (e.g., proximity, re-directives, physical tasks).",
      "Inclusive Participation: Uses practices that involve all students in responding, encouraging all students to formulate answers and participate.",
      "Equity of Individual Turns: Calls on a variety of students using a preplanned system to randomize students who are called on to ensure equity.",
      "Adequate Thinking Time: Provides adequate thinking time for responses.",
      "Monitoring Responses: Monitors student responses through focused listening and observing, circulating around the room.",
      "Error Corrections: Provides immediate, clear corrections for individual or group errors.",
      "Feedback and Acknowledgement: Provides specific feedback and positive affirmation for performance, focusing on achievement and effort.",
      "Differentiation: Adjusts the lesson based on student performance (e.g., re-teaches, provides additional practice, or moves forward).",
      "Brisk Pace: Maintains a brisk instructional pace while providing adequate thinking time. Avoids digressions.",
      "Positive Learning Environment: Promotes a positive learning environment, connecting with learners and promoting student success.",
      "Enthusiasm: Displays genuine interest in the content of the lesson and student learning.",
      "Classroom Culture: Respectful, positive student-teacher relationships are evident.",
      "Students demonstrate mutual respect.",
      "Students are comfortable sharing ideas, questions, concerns, or needs.",
      "Evidence of celebrating student success.",
      "Evidence of developing leadership skills.",
    ],
  },
  {
    name: "Student Behaviours",
    options: LIKERT,
    indicators: [
      "On-task Behavior: Exhibit on-task behavior, following the teacher's directives and completing requested tasks.",
      "Frequent Responses: Respond when asked to give verbal, written, or action responses.",
      "Cooperative Responses: Work productively with partners or team members (completing tasks, listening to partners, staying on-task).",
      "Accuracy: Provide accurate responses (at least 80% accuracy when new material is presented and at least 90% during review).",
      "Appropriate Behavior: Exhibit behavior that allows them to learn, their peers to learn, and the teacher to teach.",
    ],
  },
  {
    name: "Classroom Management Using Positive Discipline Principles:",
    options: FULL_PARTIAL,
    indicators: [
      "Positive behavior is reinforced and negative behavior is addressed through redirecting.",
      "Classroom rules & expectations are posted, taught directly, practiced, and positively reinforced.",
    ],
  },
  {
    name: "Efficient transition procedures taught, practiced, and positively reinforced.",
    options: YES_NO_NA,
    indicators: [
      "Entering Classroom",
      "Lining Up",
      "Changing activities",
      "Exiting Classroom",
    ],
  },
  {
    name: "Typical classroom routines taught directly, practiced and positively reinforced.",
    options: YES_NO_NA,
    indicators: [
      "Start of Class",
      "Whole Group Work",
      "Small Group Work",
      "Independent Seat Work",
      "Obtaining Materials",
      "Seeking help",
      "End of Class",
    ],
  },
  {
    name: "Classroom Management Using Positive Discipline Principles",
    indicators: [
      {
        name: "Attention getting cue/rule taught directly, practiced, and positively reinforced.",
        options: FULL_PARTIAL,
      },
      {
        name: "Continuous active supervision across settings and activities.",
        options: FULL_PARTIAL,
      },
      {
        name: "Desks/rooms are arranged so that all students are easily accessible by the teacher.",
        options: FULL_PARTIAL,
      },
      {
        name: "Necessary materials and supplies are accessible to students in an orderly fashion.",
        options: FULL_PARTIAL,
      },
      {
        name: "Minor problem behaviors managed positively, consistently and quickly.",
        options: FULL_PARTIAL,
      },
      {
        name: "Chronic problem behaviors anticipated and corrected.",
        options: FULL_PARTIAL,
      },
      {
        name: "Students are provided with activities to engage in if they complete work before other students.",
        options: FULL_PARTIAL,
      },
      {
        name: "Mutual Respect: Teacher demonstrates respect for students and encourages respect among students.",
        options: FULL_PARTIAL,
      },
      {
        name: "Identifying the Belief behind the Behavior: Teacher seeks to understand reasons behind student behavior.",
        options: FULL_PARTIAL,
      },
      {
        name: "Effective Communication: Teacher uses positive language and active listening techniques.",
        options: FULL_PARTIAL,
      },
      {
        name: "Understanding the Child's Perspective: Teacher shows empathy and considers students' points of view.",
        options: FULL_PARTIAL,
      },
      {
        name: "Encouragement: Teacher offers specific encouragement rather than praise to motivate students.",
        options: FULL_PARTIAL,
      },
      {
        name: "Natural and Logical Consequences: Consequences for unwanted behavior are related, respectful, reasonable, and helpful.",
        options: FULL_PARTIAL,
      },
      {
        name: "Family/Class Meetings: Regular meetings are held to build community and solve problems together.",
        options: FULL_PARTIAL_OBSERVED,
      },
      {
        name: "Self-evaluation: Students are encouraged to reflect on and evaluate their own behavior and learning.",
        options: FULL_PARTIAL,
      },
      {
        name: "Positive Time-Out: A calm-down area is available for students to regain composure when needed.",
        options: FULL_PARTIAL,
      },
      {
        name: "Focus on Solutions: Teacher involves students in finding solutions to problems rather than punishing them.",
        options: FULL_PARTIAL,
      },
      {
        name: "Encouragement of Autonomy: Students are given opportunities to make age-appropriate choices and decisions.",
        options: FULL_PARTIAL,
      },
      {
        name: "Teaching Life Skills: Social-emotional skills are explicitly taught and practiced in the classroom.",
        options: FULL_PARTIAL,
      },
    ],
  },
  {
    name: "IV. Instructional Management",
    options: YES_NO_NOT_YET,
    indicators: [
      "Uses instructional time for active academic engagement with standard-paced instruction.",
      "Provides clear directions of assignments/tasks/topics.",
      "Uses clear, consistent and concise language.",
      "Provides corrective and formative feedback.",
      "Uses scaffolding of content during instructional time.",
      "Verifies student understanding before giving individual or group work.",
      "Uses different types of mediums for teaching (e.g., videos, TEDEd lessons)",
      "Follows lesson plan.",
      "Continues prompting until students demonstrate accuracy.",
      "Uses Visible Thinking Techniques in teaching.",
      "Uses Multiple Intelligences entry point framework in teaching.",
      "Encourages creativity and imagination.",
      "Uses 21st Century Skills effectively.",
      "Uses variety of instructional strategies during teaching and learning.",
      "Uses real-life connections.",
      "Uses diagnostic assessment.",
    ],
  },
  {
    name: "Uses Thinking Tools",
    options: YES_NO_NOT_YET,
    indicators: [
      "Graphic organizers",
      "Critical Thinking Processes",
      "Convergent vs Divergent Thinking",
      "Computational Thinking",
    ],
  },
  {
    name: "Instructional Management",
    options: YES_NO_NOT_YET,
    indicators: [
      "Uses reflections.",
      "Gives continuous feedback.",
      "Engages students during learning.",
      "Teaches FWS values of Faith, Honesty, Respect, Perseverance, and Innovation",
      "Starts class with mindfulness activity.",
      "Actively involves all/majority of students in lesson.",
    ],
  },
  {
    name: "Lesson Design and Planning (Instructional Practices & Strategies)",
    options: CONSISTENCY,
    indicators: [
      "Clear learning objectives are communicated to students.",
      "Lesson is well-structured with a clear beginning, middle, and end.",
      "Activities are aligned with objectives and standards.",
      "Incorporates a variety of resources and materials.",
      "Alternates between whole & small group activities.",
      "Plans for efficient transitions.",
      "Ensures equitable student participation.",
    ],
  },
  {
    name: "Instructional Methods (Instructional Practices & Strategies)",
    options: CONSISTENCY,
    indicators: [
      "Uses direct instruction effectively when introducing new concepts.",
      'Implements guided practice with gradual release of responsibility ("I do, we do, you do")',
      "Facilitates independent practice opportunities.",
      "Utilizes cooperative learning strategies.",
      "Incorporates inquiry-based learning techniques.",
      "Uses modeling and think-aloud strategies.",
      "Implements mini-lessons/focus lessons (5-7 mins).",
      "Provides scaffolding as needed.",
      "Uses lecture/presentation techniques effectively.",
      "Incorporates visual aids in instruction.",
    ],
  },
  {
    name: "Differentiation and Personalization (Instructional Practices & Strategies)",
    options: CONSISTENCY,
    indicators: [
      "Adapts content based on students' readiness levels.",
      "Differentiates learning processes.",
      "Offers choice in how students demonstrate learning (student products).",
      "Provides differentiated skill development opportunities.",
      "Offers varied levels of support.",
      "Allows flexible learning time.",
      "Uses flexible, fluid grouping strategies.",
    ],
  },
  {
    name: "Higher-Order Thinking Skills (Instructional Practices & Strategies)",
    options: CONSISTENCY,
    indicators: [
      "Asks open-ended questions that promote critical thinking.",
      "Encourages problem-solving and analytical skills.",
      "Provides opportunities for creative thinking.",
      "Promotes metacognitive strategies.",
    ],
  },
  {
    name: "Technology Integration - Need Based [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Uses technology to enhance instruction (e.g., computer, document camera, projector, audio, TV).",
      "Facilitates student use of technology for learning (e.g., computer, online resources, podcasting).",
      "Integrates digital literacy skills into lessons.",
      "Uses technology resources from adopted programs.",
      "Incorporates other technology resources to enhance teaching and learning.",
    ],
  },
  {
    name: "Formative Assessment and Checking for Understanding [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Uses exit tickets or other quick checks for understanding.",
      "Implements peer and self-assessment strategies.",
      "Provides timely and specific feedback to students.",
      "Adjusts instruction based on formative assessment data.",
      "Uses verbal questioning techniques.",
      "Monitors student practice.",
      "Employs Total Group Response techniques (e.g., white boards, show of hands, choral response).",
      "Incorporates Writing to Learn activities.",
      "Uses formative assessments (e.g., quizzes - oral/written)",
      "Coaches students.",
    ],
  },
  {
    name: "Literacy Strategies [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Incorporates vocabulary instruction across content areas (including six-step model).",
      "Uses graphic organizers to support comprehension.",
      "Implements reading strategies appropriate to the content.",
      "Provides opportunities for meaningful writing.",
      "Incorporates writing across the curriculum.",
      "Shows evidence of writing process instruction.",
      "Uses strategies like Write from the Beginning.",
    ],
  },
  {
    name: "Engagement Strategies [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Uses hooks or anticipatory sets to engage students.",
      "Implements think-pair-share or other collaborative discussion techniques.",
      "Utilizes movement or kinesthetic activities.",
      "Incorporates real-world connections and applications.",
      "Uses manipulatives/hands-on materials.",
    ],
  },
  {
    name: "Research based Strategies - Need Based [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Implements reciprocal teaching.",
      "Uses SDAIE strategies.",
      "Employs frontloading strategies.",
      "Utilizes Thinking Maps.",
      "Implements Teach for Success techniques.",
      "Uses VTR.",
    ],
  },
  {
    name: "Classroom Discourse [Instructional Practices & Strategies]",
    options: CONSISTENCY,
    indicators: [
      "Facilitates productive academic discussions.",
      "Encourages student-to-student interactions.",
      "Promotes use of academic language.",
      "Asks follow-up questions to deepen understanding.",
      "Facilitates student-led discussions/presentations.",
      "Effectively uses teacher-directed Q& A.",
    ],
  },
  {
    name: "VI. Quantitative Data",
    options: null,
    indicators: [
      "Quantitative Data: Time observed: (minutes)",
      "Quantitative Data: Individual responses",
      "Quantitative Data: Partner responses.",
      "Quantitative Data: Group responses.",
      "On-Task Behavior: Time observed (minutes).",
      "On-Task Behavior: Intervals On-Task.",
      "On-Task Behavior: Intervals Off-Task.",
      "On-Task Behavior: Intervals On-Task.",
      "Positive Interactions:",
      "Negative Interactions:",
    ],
  },
  {
    name: "VII. Comments",
    options: null,
    indicators: [
      "Strengths:",
      "Areas for Growth:",
      "Next Steps:",
      "Observee Feedback",
    ],
  },
];

type IndicatorDefinition = string | { name: string; options: string[] | null };

function normalizeName(value: string): string {
  return value
    .replace(/^\s*\d+\.\s+/, "")
    .replace(/\s+\*$/, "")
    .replace(/\s*:\s*$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function answerAliases(name: string): string[] {
  const aliases = new Set([normalizeName(name)]);
  if (name === "Strengths:") aliases.add(normalizeName("VII. Comments"));
  if (name === "Areas for Growth:")
    aliases.add(normalizeName("Areas for Growth"));
  if (name === "Next Steps:") aliases.add(normalizeName("Next Steps"));
  return [...aliases];
}

function questionType(options: string[] | null): "CHOICE" | "TEXT" {
  return options?.length ? "CHOICE" : "TEXT";
}

function scoreFor(value: string | null): number {
  if (!value) return 0;
  const normalized = value.toLowerCase();
  const scores: Record<string, number> = {
    "all of the time": 4,
    "most of the time": 3,
    "some of the time": 2,
    never: 1,
    "no opportunity to observe": 0,
    consistently: 4,
    sometimes: 2,
    rarely: 1,
    "not observed": 0,
    full: 3,
    partial: 2,
    "not in place": 1,
    yes: 1,
    no: 0,
    "n/a": 0,
    "not yet": 0,
  };
  return scores[normalized] ?? 0;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const templateResult = await client.query<{ id: string }>(
      `SELECT id FROM rubric_templates WHERE lower(name) = lower($1) LIMIT 1`,
      [TEMPLATE_NAME],
    );
    const templateId = templateResult.rows[0]?.id ?? randomUUID();
    if (!templateResult.rows[0]) {
      await client.query(
        `INSERT INTO rubric_templates (id, name, description, is_global, is_active, template_type, created_at, updated_at)
         VALUES ($1, $2, $3, true, true, 'CLASSROOM_OBSERVATION', NOW(), NOW())`,
        [templateId, TEMPLATE_NAME, SECTION_DESCRIPTION],
      );
    }

    const existingAnswers = await client.query<{
      observation_id: string;
      indicator_name: string;
      score: number;
      note: string | null;
      text_value: string | null;
      selected_option: string | null;
    }>(
      `SELECT oa.observation_id, ri.name AS indicator_name, oa.score, oa.note, oa.text_value, oa.selected_option
         FROM observation_answers oa
         JOIN rubric_indicators ri ON ri.id = oa.indicator_id
         JOIN observations o ON o.id = oa.observation_id
        WHERE o.template_id = $1`,
      [templateId],
    );

    const answerMap = new Map<string, (typeof existingAnswers.rows)[number]>();
    for (const answer of existingAnswers.rows) {
      const key = `${answer.observation_id}:${normalizeName(answer.indicator_name)}`;
      if (!answerMap.has(key)) answerMap.set(key, answer);
    }

    await client.query(`DELETE FROM rubric_sections WHERE template_id = $1`, [
      templateId,
    ]);

    let sectionOrder = 0;
    let indicatorCount = 0;
    const insertedIndicators: Array<{
      id: string;
      name: string;
      options: string[] | null;
      questionType: "CHOICE" | "TEXT";
    }> = [];

    for (const section of sections) {
      const sectionId = randomUUID();
      await client.query(
        `INSERT INTO rubric_sections (id, template_id, name, weight, sort_order, created_at)
         VALUES ($1, $2, $3, 0, $4, NOW())`,
        [sectionId, templateId, section.name, sectionOrder++],
      );

      let indicatorOrder = 0;
      for (const item of section.indicators as IndicatorDefinition[]) {
        const name = typeof item === "string" ? item : item.name;
        const options: string[] | null =
          (typeof item === "string" ? section.options : item.options) ?? null;
        const qType = questionType(options);
        const indicatorId = randomUUID();
        await client.query(
          `INSERT INTO rubric_indicators
             (id, section_id, name, description, sort_order, question_type, score_options, created_at)
           VALUES ($1, $2, $3, NULL, $4, $5::"IndicatorQuestionType", $6::jsonb, NOW())`,
          [
            indicatorId,
            sectionId,
            name,
            indicatorOrder++,
            qType,
            JSON.stringify(options ?? null),
          ],
        );
        insertedIndicators.push({
          id: indicatorId,
          name,
          options,
          questionType: qType,
        });
        indicatorCount += 1;
      }
    }

    const observations = await client.query<{ id: string }>(
      `SELECT id FROM observations WHERE template_id = $1`,
      [templateId],
    );

    let restoredAnswers = 0;
    for (const observation of observations.rows) {
      for (const indicator of insertedIndicators) {
        const answer = answerAliases(indicator.name)
          .map((alias) => answerMap.get(`${observation.id}:${alias}`))
          .find(Boolean);
        if (!answer) continue;

        const selected = answer.selected_option ?? answer.note;
        const text = answer.text_value ?? answer.note;
        await client.query(
          `INSERT INTO observation_answers
             (id, observation_id, indicator_id, score, note, text_value, selected_option, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
           ON CONFLICT (observation_id, indicator_id) DO UPDATE SET
             score = EXCLUDED.score,
             note = EXCLUDED.note,
             text_value = EXCLUDED.text_value,
             selected_option = EXCLUDED.selected_option,
             updated_at = NOW()`,
          [
            randomUUID(),
            observation.id,
            indicator.id,
            indicator.questionType === "CHOICE" ? scoreFor(selected) : 0,
            indicator.questionType === "CHOICE" ? selected : text,
            indicator.questionType === "TEXT" ? text : null,
            indicator.questionType === "CHOICE" ? selected : null,
          ],
        );
        restoredAnswers += 1;
      }
    }

    await client.query("COMMIT");
    console.log(
      JSON.stringify(
        {
          templateId,
          sections: sections.length,
          indicators: indicatorCount,
          observations: observations.rowCount,
          restoredAnswers,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(
    "Failed to seed Detailed Classroom Observation template:",
    error,
  );
  process.exit(1);
});
