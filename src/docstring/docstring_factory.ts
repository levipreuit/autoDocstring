import { render } from "mustache";
import { DocstringParts } from "../docstring_parts";
import { TemplateData } from "./template_data";
import { dedent } from "ts-dedent";
import Mustache = require("mustache");

// Disable HTML-escaping behavior globally
Mustache.escape = (text: string) => text;

export class DocstringFactory {
    private template: string;
    private quoteStyle: string;

    private startOnNewLine: boolean;
    private includeDescription: boolean;
    private includeName: boolean;
    private guessTypes: boolean;
    private includeVarArgs: boolean;
    private includePosOnlyKwOnlyLabels: boolean;

    constructor(
        template: string,
        quoteStyle = '"""',
        startOnNewLine = false,
        includeDescription = true,
        includeName = false,
        guessTypes = true,
        includeVarArgs = true,
        includePosOnlyKwOnlyLabels = false,
    ) {
        this.quoteStyle = quoteStyle;

        this.startOnNewLine = startOnNewLine;
        this.guessTypes = guessTypes;
        this.includeName = includeName;
        this.includeDescription = includeDescription;
        this.includeVarArgs = includeVarArgs;
        this.includePosOnlyKwOnlyLabels = includePosOnlyKwOnlyLabels;

        this.template = template;
    }

    public generateDocstring(docstringParts: DocstringParts, indentation = ""): string {
        const templateData = new TemplateData(
            docstringParts,
            this.guessTypes,
            this.includeName,
            this.includeDescription,
            this.includeVarArgs,
            this.includePosOnlyKwOnlyLabels,
        );

        let docstring = render(this.template, templateData);

        docstring = this.addSnippetPlaceholders(docstring);
        docstring = this.condenseNewLines(docstring);
        docstring = this.condenseTrailingNewLines(docstring);
        docstring = this.commentText(docstring);
        docstring = this.indentDocstring(docstring, indentation);

        return docstring;
    }

    public toString(): string {
        return dedent`
        DocstringFactory Configuration
        quoteStyle:
            ${this.quoteStyle}
        startOnNewLine:
            ${this.startOnNewLine}
        guessTypes:
            ${this.guessTypes}
        includeName:
            ${this.includeName}
        includeDescription:
            ${this.includeDescription}
        template:
        ${this.template}
        `;
    }

    private addSnippetPlaceholders(snippetString: string): string {
        let placeholderNumber = 0;
        snippetString = snippetString.replace(/@@@/g, () => {
            return (++placeholderNumber).toString();
        });

        return snippetString;
    }

    private condenseNewLines(snippet: string): string {
        return snippet.replace(/\n{3,}/gm, "\n\n");
    }

    private condenseTrailingNewLines(snippet: string): string {
        return snippet.replace(/(?:\r?\n){3,}$/g, "\n\n");
    }

    private commentText(snippet: string): string {
        if (this.startOnNewLine) {
            snippet = "\n" + snippet;
        }

        return this.quoteStyle + snippet + this.quoteStyle;
    }

    private indentDocstring(snippet: string, indentation: string): string {
        const snippetLines = snippet.split("\n");

        snippetLines.forEach((line, index) => {
            if (line !== "") {
                snippetLines[index] = indentation + line;
            }
        });

        const lastIndex = snippetLines.length - 1;
        snippetLines[lastIndex] = snippetLines[lastIndex].trimEnd();

        return snippetLines.join("\n");
    }
}
