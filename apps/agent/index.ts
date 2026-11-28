import { OpenRouter } from '@openrouter/sdk';
import type { ChatToolCall } from '@openrouter/sdk/models';
import { resolve } from 'node:path';


const client = new OpenRouter({
    apiKey: process.env.OPEN_ROUTER_API_KEY,
    httpReferer: '', // Optional. Site URL for rankings on openrouter.ai.
    appTitle: 'cloud-agent', // Optional. Site title for rankings on openrouter.ai.
  });

// const REPO_URL = 'https://github.com/parmarKaran01/ctw.git'
const TODO_APP_PATH = resolve(import.meta.dir, "../../todo-app")
const PROMPT = `can you add a simple counter logic with button in this todo app? ${TODO_APP_PATH}`

const memory = [{
    role: "system",
    content: "You are a helpful coding agent, use bash tool to explore files before answering questions about them"
},{
    role: 'user',
    content: PROMPT
}]

const tools = [
    {
        type: 'function',
        function: {
            name: "bash",
            description: "Run a bash command and return its stdout, stderr and exit code",
            parameters: {
                type: "object",
                properties: {
                    command: {
                        type: "string",
                    }
                },
                required: ['command']
            }
        }
    }
]

async function runBash(command : string){
    const result = await Bun.$`bash -c ${command}`.nothrow().quiet();
    return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode
    }
}

async function callLLM(){
    const response = await client.chat.send({
        chatRequest: {
          model: 'particle-ai/particle-1:free',
        //   model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
          messages: memory,
          tools,
          stream: false
        },
      });

      if(!('choices' in response)){
        throw new Error("Expected a non streaming response")
      }
      const choice = response.choices[0];
      if(!choice){
        throw new Error("Expected the model to return a choice");
      }

      memory.push(choice.message);
      return response
}

async function getToolCallResponse(toolCall: ChatToolCall){
    if(toolCall.type == "function" && toolCall.function.name === "bash"){
        const { command } = JSON.parse(toolCall.function.arguments);
        console.log("Command", command);
        const result = await runBash(command);
        return {
            role: 'tool',
            toolCallId: toolCall.id,
            content:  JSON.stringify(result)
        }
    }

    throw new Error("No Tool calls defined");
}

const maxIterations = 10;
let iterations = 0;
// let didReachMaxIterations = true

const  startAgent = async () => {
while(iterations<maxIterations){
    iterations++;
    const response = await callLLM();
    const choice = response.choices[0];

    const toolCalls = choice?.message.toolCalls

    if(!toolCalls || toolCalls.length === 0){
        // didReachMaxIterations = false
        break;
    }

    for(let tool of toolCalls){
        memory.push(await getToolCallResponse(tool))
    }

}

console.log("Message", memory[memory.length - 1]?.content);
}


startAgent();






