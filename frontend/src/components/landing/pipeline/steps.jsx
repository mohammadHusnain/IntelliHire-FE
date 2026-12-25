import { Chip, Line, Papers, Ranking, Round, Speaker, Weights } from "./things";

/**
 * The six steps. `things` stand around the centre: [x, y, which way the dots run, what it is], in percent of the picture.
 * x also says which edge a thing hugs, so nothing sticks out at 0 or 100.
 */
export const STEPS = [
  {
    who: "You",
    title: "Create the role",
    desc: "Set the title, required skills, experience and any custom application fields. The application form is generated for you.",
    things: [
      [6, 14, "in", <Chip strong>Frontend Developer</Chip>],
      [96, 24, "in", <Chip>React, TypeScript</Chip>],
      [4, 80, "in", <Chip>2 years of experience</Chip>],
      [94, 86, "in", <Chip>Your own question</Chip>],
    ],
  },
  {
    who: "You",
    title: "Share the application link",
    desc: "Post it on LinkedIn, university groups, your talent communities or anywhere else. Every application lands in one place.",
    things: [
      [20, 6, "out", <Chip>LinkedIn</Chip>],
      [96, 20, "out", <Chip>University group</Chip>],
      [90, 82, "out", <Chip>Your community</Chip>],
      [6, 74, "in", <Papers label="Applications" />],
    ],
  },
  {
    who: "AI",
    title: "AI analyses every CV",
    desc: "Skills, education, projects and experience are extracted and scored against the role, producing a ranked shortlist.",
    things: [
      [6, 26, "in", <Papers label="Every CV" />],
      [100, 24, "out", <Ranking />],
      [50, 98, "in", <Weights />],
    ],
  },
  {
    who: "AI",
    title: "AI screening interview",
    desc: "Shortlisted candidates complete a first-round interview assessing communication, motivation and role understanding.",
    things: [
      [0, 18, "out", <Speaker who="Interviewer" />],
      [100, 30, "in", <Speaker who="Candidate" />],
      [4, 84, "out", <Chip>Communication</Chip>],
      [54, 98, "out", <Chip>Motivation</Chip>],
      [100, 80, "out", <Chip>Role understanding</Chip>],
    ],
  },
  {
    who: "AI",
    title: "AI technical interview",
    desc: "Role-specific questions, personalised to each candidate's CV, test real technical depth.",
    things: [
      [0, 18, "in", <Line label="From the CV">Built a design system in <b>React</b></Line>],
      [100, 82, "out", <Line label="The question asked">How did you keep its components consistent?</Line>],
      [4, 88, "out", <Chip>Frontend Developer</Chip>],
    ],
  },
  {
    who: "You",
    title: "Your team decides",
    desc: "One report combines CV match, screening and technical results with strengths and risks. People make the final call.",
    decides: true,
    things: [
      [0, 16, "in", <Round name="CV match" score={90} weight={30} />],
      [100, 14, "in", <Round name="Screening" score={80} weight={30} />],
      [0, 88, "in", <Round name="Technical" score={85} weight={40} />],
      [96, 82, "out", <Chip strong>Selected</Chip>],
    ],
  },
];
