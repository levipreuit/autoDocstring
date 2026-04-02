export function tokenizeDefinition(functionDefinition: string): string[] {
    const definitionPattern =
        /(?:def|class)\s+[\p{L}\p{N}_]+(?:\[[^\]]*\])?\s*\(([\s\S]*?)\)\s*(->\s*(["']?)[\w[\], |.()*"']*\3)?:\s*(?:#.*)?$/u;

    const match = definitionPattern.exec(functionDefinition);
    if (match == undefined || match[1] == undefined) {
        return [];
    }

    const tokens = tokenizeParameterString(stripComments(match[1]));

    if (match[2] != undefined) {
        tokens.push(match[2]);
    }

    return tokens;
}

function stripComments(parameterString: string): string {
    let result = "";
    let i = 0;
    while (i < parameterString.length) {
        if (parameterString[i] === "#") {
            const eol = parameterString.indexOf("\n", i);
            if (eol === -1) break; // comment runs to end of string — drop remainder
            i = eol; // resume at the newline; it will be added on the next iteration
        } else {
            result += parameterString[i++];
        }
    }
    return result;
}

function tokenizeParameterString(parameterString: string): string[] {
    const stack: string[] = [];
    const parameters: string[] = [];
    let arg = "";

    let position = parameterString.length - 1;

    while (position >= 0) {
        const top = stack[stack.length - 1];
        let char = parameterString.charAt(position);

        /* todo
            '<' char,
            error management
        */
        // Triple-quote strings must be handled before single-quote cases
        if (
            (char === '"' || char === "'") &&
            parameterString.charAt(position - 1) === char &&
            parameterString.charAt(position - 2) === char &&
            (stack.length === 0 || stack[stack.length - 1] === char + char + char)
        ) {
            const tripleQ = char + char + char;
            if (stack[stack.length - 1] === tripleQ) {
                stack.pop();
            } else {
                stack.push(tripleQ);
            }
            arg = tripleQ + arg;
            position -= 3;
            continue;
        }

        switch (true) {
            // 1. Check for top level comma and push arg to array
            case char === "," && stack.length === 0:
                parameters.unshift(arg);
                arg = "";
                position -= 1;
                continue;

            // 2. Check for closing double or single quote of string (not backslash-escaped)
            case char === '"' && top === '"' && parameterString.charAt(position - 1) !== '\\':
            case char === "'" && top === "'" && parameterString.charAt(position - 1) !== '\\':
                stack.pop();
                break;

            // 3. Do nothing if quote at the top of stack (single or triple)
            case top === '"':
            case top === "'":
            case top === '"""':
            case top === "'''":
                break;

            // 4. Push single and double quotes to stack (not backslash-escaped)
            case char === '"' && parameterString.charAt(position - 1) !== '\\':
            case char === "'" && parameterString.charAt(position - 1) !== '\\':
                stack.push(char);
                break;

            // 5. Check for closing of tuples, arrays, or dicts
            case char === "(" && top === ")":
            case char === "[" && top === "]":
            case char === "{" && top === "}":
                stack.pop();
                break;

            // 6. Do nothing if closing char but no matching char on stack
            case char === "(":
            case char === "[":
            case char === "{":
                break;

            // 7. Push opening char to stack
            case char === ")":
            case char === "]":
            case char === "}":
                stack.push(char);
                break;

            // 8. Disregard whitespace at top level of stack
            case char === " " && stack.length === 0:
            case char === "\n" && stack.length === 0:
            case char === "\t" && stack.length === 0:
                position -= 1;
                continue;

            // 9. Surround pipe character with whitespace
            case char === "|":
                char = ` ${char}`;
                arg = ` ${arg}`;
                break;
        }

        arg = char + arg;
        position -= 1;
    }

    if (arg.length > 0) {
        parameters.unshift(arg);
    }

    return parameters;
}
