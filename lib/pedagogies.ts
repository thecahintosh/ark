export const methods = {
 adaptive:'Choose and combine suitable methods based on the concept. State your choice and follow it.',
 reverse:'Start with a phenomenon, prediction, experiment and observation. Reveal theory only afterwards; apply it.',
 contrastive:'Compare two relevant mechanisms under comparable conditions; isolate causal differences; derive, quantify and evaluate trade-offs.',
 first_principles:'Define primitives and assumptions, derive the mechanism step by step, generalize, solve and examine limits.',
 socratic:'Use a sequence of guided questions leading to insight; explain misconceptions.',
 problem:'Start with a concrete problem, attempt a solution, introduce theory as needed, solve and transfer.',
 case:'Introduce a concrete case, identify the problem, analyze evidence using theory and transfer to another case. Label hypothetical cases.',
 visual:'Use clear text diagrams, Markdown tables, spatial explanations and worked examples; explain each visual.',
 feynman:'Explain simply, expose gaps, rebuild precision, then explain back using an example.',
 numerical:'Begin with a fully worked numerical, derive the general relationship, explain each variable and limitations.',
 direct:'Present logically ordered definitions, mechanisms, examples, applications and limitations.',
 interleaved:'Alternate related ideas through carefully chosen contrasting examples, then synthesize.',
 mastery:'Teach in small steps with practice and feedback; never claim mastery from delivery alone.',
 project:'Introduce a small project, derive the required concepts, work through implementation and reflect.',
 connection:'Use genuinely relevant concepts from prior courses as bridges; distinguish shared principles from course-specific differences.'
} as const;
export type Method=keyof typeof methods;
export const labels:Record<Method,string>={adaptive:'Adaptive hybrid',reverse:'Reverse learning',contrastive:'Contrastive-causal',first_principles:'First principles',socratic:'Socratic',problem:'Problem-based',case:'Case-based',visual:'Visual learning',feynman:'Feynman',numerical:'Numerical-first',direct:'Direct instruction',interleaved:'Interleaved',mastery:'Mastery learning',project:'Project-based',connection:'Connection-based'};
