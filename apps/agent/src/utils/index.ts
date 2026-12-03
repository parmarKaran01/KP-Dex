export const MAIN_TOOLS = [
  {
    type: "function",
    function: {
      name: "bash",
      description:
        "Run a bash command and return its stdout, stderr and exit code",
      parameters: {
        type: "object",
        properties: {
          command: {
            type: "string",
          },
        },
        required: ["command"],
      },
    },
  },
];

export const SUBAGENT_TOOL = {
  type: "function",
  function: {
    name: "sub_agent",
    description:
      "use this when you need to delegate a difficult  self sustained task like (multistep analysis, deep investigation, tracing logic across files) to a sub agent. The SubAgent has its own fresh context and the same set of tools available except the sub_agent tool. Returns the subgents final report",
    parameters: {
      type: "object",
      properties: {
        task: {
          type: "string",
        },
      },
      required: ["task"],
    },
  },
};
