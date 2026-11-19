import type { Request, RequestSpec } from "caido:utils";

import type { Parameter } from "../types/check-v2";

type ParsedParameter = { name: string; value: string };

function extractQueryParameters(request: Request): ParsedParameter[] {
  const query = request.getQuery();
  if (!query) return [];

  const params = new URLSearchParams(query);
  const result: ParsedParameter[] = [];
  for (const [name, value] of params.entries()) {
    if (name !== "") {
      result.push({ name, value });
    }
  }
  return result;
}

function extractBodyParameters(request: Request): ParsedParameter[] {
  const body = request.getBody()?.toText();
  if (!body) return [];

  try {
    const params = new URLSearchParams(body);
    const result: ParsedParameter[] = [];
    for (const [name, value] of params.entries()) {
      if (name !== "") {
        result.push({ name, value });
      }
    }
    return result;
  } catch {
    return [];
  }
}

type InjectOptions = {
  baseRequest: Request;
  name: string;
  source: "query" | "body" | "header";
};

function createInject(
  options: InjectOptions,
): (newValue: string) => RequestSpec {
  const { baseRequest, name, source } = options;

  return (newValue: string): RequestSpec => {
    const requestSpec = baseRequest.toSpec();

    switch (source) {
      case "query": {
        const currentQuery = baseRequest.getQuery();
        const params = new URLSearchParams(currentQuery);
        params.set(name, newValue);
        requestSpec.setQuery(params.toString());
        break;
      }
      case "body": {
        const body = baseRequest.getBody()?.toText();
        if (body === undefined) return requestSpec;

        try {
          const params = new URLSearchParams(body);
          params.set(name, newValue);
          requestSpec.setBody(params.toString());
        } catch {
          // fallback
        }
        break;
      }
      case "header": {
        requestSpec.setHeader(name, newValue);
        break;
      }
    }

    return requestSpec;
  };
}

export function extractParameters(
  request: Request,
  options: { reflected?: boolean; responseBody?: string } = {},
): Parameter[] {
  const parameters: Parameter[] = [];

  for (const { name, value } of extractQueryParameters(request)) {
    parameters.push({
      name,
      value,
      source: "query",
      inject: createInject({ baseRequest: request, name, source: "query" }),
    });
  }

  const requestBody = request.getBody();
  if (
    request.getMethod().toUpperCase() !== "GET" &&
    requestBody !== undefined
  ) {
    for (const { name, value } of extractBodyParameters(request)) {
      parameters.push({
        name,
        value,
        source: "body",
        inject: createInject({ baseRequest: request, name, source: "body" }),
      });
    }
  }

  const responseBody = options.responseBody;
  if (options.reflected === true && responseBody !== undefined) {
    return parameters.filter((parameter) =>
      responseBody.includes(parameter.value),
    );
  }

  return parameters;
}
