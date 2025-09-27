const crypto = require("crypto");
const config = require("../config");
const { getTimestampMillis, getTimezoneOffset, getCurrentTimezone, getLocalTimeISO, getCurrentDate, getCurrentTime, getCurrentDateTime, getCurrentWeekday, getUnixTimestamp, getUTCTimeString, formatLocalTime } = require('../utils/time');

// 常量定义
const DEFAULT_USER_AGENT = config.userAgent;

function generateUUID() {
    const bytes = crypto.randomBytes(16);

    // 设置版本号 (4)
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    // 设置变体 (10)
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    // 转换为UUID格式: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    const hex = bytes.toString("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
        12,
        16
    )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function parseJwtToken(token) {
    try {
        if (!token) {
            return { email: '', userId: '', userName: 'Guest' };
        }

        const parts = token.split('.');
        if (parts.length !== 3) {
            return { email: '', userId: '', userName: 'Guest' };
        }

        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());

        const email = payload.email || '';

        const userId = payload.sub || payload.userId || payload.id || payload.user_id || '';

        const userName = email ? email.split('@')[0] : 'Guest';

        return { email, userId, userName };
    } catch (error) {
        console.error('Failed to parse JWT token:', error.message);
        return { email: '', userId: '', userName: 'Guest' };
    }
}

function constructPayload(token, userID, userAgent, chatID, requestID, timezone = 'Asia/Shanghai') {
    const timestamp = getTimestampMillis().toString();
    const timezoneOffset = getTimezoneOffset().toString();

    if (!chatID) {
        chatID = generateUUID();
    }
    const currentURL = `https://chat.z.ai/c/${chatID}`;
    const pathname = `/c/${chatID}`;

    if (!userAgent) {
        userAgent = DEFAULT_USER_AGENT;
    }

    const data = {
        'timestamp': timestamp,
        'requestId': requestID,
        'user_id': userID,
        'token': token,
        'user_agent': userAgent,
        'current_url': currentURL,
        'pathname': pathname,
        'timezone': getCurrentTimezone(timezone),
        'timezone_offset': timezoneOffset,
        'local_time': getLocalTimeISO(),
        'utc_time': getUTCTimeString(),

        'version': '0.0.1',
        'platform': 'web',
        'language': 'zh-CN',
        'languages': 'zh-CN',
        'cookie_enabled': 'false',
        'screen_width': '2560',
        'screen_height': '1440',
        'screen_resolution': '2560x1440',
        'viewport_height': '1322',
        'viewport_width': '2005',
        'viewport_size': '2005x1322',
        'color_depth': '24',
        'pixel_ratio': '2',
        'search': '',
        'hash': '',
        'host': 'chat.z.ai',
        'hostname': 'chat.z.ai',
        'protocol': 'https:',
        'referrer': '',
        'title': 'Chat with Z.ai - Free AI Chatbot powered by GLM-4.5',
        'is_mobile': 'false',
        'is_touch': 'false',
        'max_touch_points': '0',
        'browser_name': 'Chrome',
        'os_name': 'Mac OS'
    };

    const keys = Object.keys(data).sort();
    const sortedPayload = keys.map(k => `${k},${data[k]}`).join(',');

    const urlParams = keys.map(k => `${encodeURIComponent(k)}=${encodeURIComponent(data[k])}`).join('&');

    return { sortedPayload, urlParams };
}

function generateSignature(vl, mt, token, primarySecret) {
    const timestampMs = getTimestampMillis();
    const minuteBucket = Math.floor(timestampMs / 60000);
    const minuteBucketStr = minuteBucket.toString();

    const level1Data = `${token}|${minuteBucketStr}`;
    const mac1 = crypto.createHmac('sha256', primarySecret);
    mac1.update(level1Data);
    const derivedKeyHex = mac1.digest('hex');

    const timestamp = timestampMs.toString();
    const level2Data = `${vl}|${mt}|${timestamp}`;
    const mac2 = crypto.createHmac('sha256', derivedKeyHex);
    mac2.update(level2Data);
    const signature = mac2.digest('hex');

    return { signature, timestamp };
}

function createSignature(options = {}) {
    const {
        token = '',
        userID = '',
        userAgent = '',
        chatID = '',
        requestID = '',
        primarySecret = '',
        mt = '',
        timezone = 'Asia/Shanghai'
    } = options;

    const { sortedPayload, urlParams } = constructPayload(token, userID, userAgent, chatID, requestID, timezone);

    const { signature, timestamp } = generateSignature(sortedPayload, mt, token, primarySecret);

    return {
        signature,
        timestamp,
        urlParams
    };
}

class ZAITransformer {
    name = "zai";

    constructor(options = {}) {
        this.options = options;
        this.zaiSecret = options.zaiSecret || 'junjie';
        this.timezone = options.timezone || 'Asia/Shanghai';
    }

    async getToken() {
        return fetch("https://chat.z.ai/api/v1/auths/", {
            headers: {
                "User-Agent": config.userAgent,
                Referer: "https://chat.z.ai/",
            },
        })
            .then((res) => res.json())
            .then((res) => res.token);
    }

    async transformRequestIn(request, provider) {
        const token = config.anonymous ? await this.getToken() : provider.token;
        const messages = [];
        for (const origMsg of request.messages || []) {
            const msg = { ...origMsg };
            if (msg.role === "system") {
                msg.role = "user";
                if (Array.isArray(msg.content)) {
                    msg.content = [
                        {
                            type: "text",
                            text: "This is a system command, you must enforce compliance.",
                        },
                        ...msg.content,
                    ];
                } else if (typeof msg.content === "string") {
                    msg.content = `This is a system command, you must enforce compliance.${msg.content}`;
                }
            } else if (msg.role === "user") {
                if (Array.isArray(msg.content)) {
                    const newContent = [];
                    for (const part of msg.content) {
                        if (
                            part?.type === "image_url" &&
                            part?.image_url?.url &&
                            typeof part.image_url.url === "string" &&
                            !part.image_url.url.startsWith("http")
                        ) {
                            // 上传图片
                            newContent.push(part);
                        } else {
                            newContent.push(part);
                        }
                    }
                    msg.content = newContent;
                }
            }
            messages.push(msg);
        }

        // 生成聊天ID和请求ID
        const chatId = generateUUID();
        const requestId = generateUUID();

        // 从token解析用户信息
        const { userId, userName } = parseJwtToken(token);

        // 获取最后一条消息作为mt值
        let mt = '';
        if (messages.length > 0) {
            const lastMessage = messages[messages.length - 1];
            if (lastMessage.content) {
                if (typeof lastMessage.content === 'string') {
                    mt = lastMessage.content;
                } else if (Array.isArray(lastMessage.content)) {
                    // 如果是数组，提取text类型的内容
                    const textContent = lastMessage.content.find(part => part.type === 'text');
                    mt = textContent ? textContent.text : '';
                }
            }
        }

        // 生成签名 (使用配置的密钥)
        let signatureHeaders = {};
        let requestUrl = "https://chat.z.ai/api/chat/completions";
        if (mt) {
            const signatureData = createSignature({
                token,
                userID: userId,
                userAgent: DEFAULT_USER_AGENT,
                chatID: chatId,
                requestID: requestId,
                primarySecret: this.zaiSecret,
                mt: mt,
                timezone: this.timezone
            });

            signatureHeaders = {
                "X-Signature": signatureData.signature
            };

            // 拼接URL参数：原始URL + 签名前的字符串 + signature_timestamp
            requestUrl = `${requestUrl}?${signatureData.urlParams}&signature_timestamp=${signatureData.timestamp}`;
        }

        return {
            body: {
                stream: true,
                model: request.model,
                messages: messages,
                params: {},
                features: {
                    image_generation: false,
                    web_search: false,
                    auto_web_search: false,
                    preview_mode: false,
                    flags: [],
                    features: [],
                    enable_thinking: !!request.reasoning,
                },
                variables: {
                    "{{USER_NAME}}": userName,
                    "{{USER_LOCATION}}": "Unknown",
                    "{{CURRENT_DATETIME}}": getCurrentDateTime(),
                    "{{CURRENT_DATE}}": getCurrentDate(),
                    "{{CURRENT_TIME}}": getCurrentTime(),
                    "{{CURRENT_WEEKDAY}}": getCurrentWeekday(),
                    "{{CURRENT_TIMEZONE}}": config.timezone,
                    "{{USER_LANGUAGE}}": "zh-CN",
                },
                model_item: {},
                tools:
                    !request.reasoning && request.tools?.length
                        ? request.tools
                        : undefined,
                chat_id: chatId,
                id: requestId,
            },
            config: {
                url: new URL(requestUrl),
                headers: {
                    Accept: "*/*",
                    "Accept-Language": "zh-CN",
                    Authorization: `Bearer ${token || ""}`,
                    "Cache-Control": "no-cache",
                    Connection: "keep-alive",
                    "Content-Type": "application/json",
                    Origin: "https://chat.z.ai",
                    Pragma: "no-cache",
                    Referer: "https://chat.z.ai/",
                    "Sec-Fetch-Dest": "empty",
                    "Sec-Fetch-Mode": "cors",
                    "Sec-Fetch-Site": "same-origin",
                    "User-Agent": DEFAULT_USER_AGENT,
                    "X-FE-Version": "prod-fe-1.0.88",
                    ...signatureHeaders,
                },
            },
        };
    }

    async transformResponseOut(response, context) {
        if (response.headers.get("Content-Type")?.includes("application/json")) {
            let jsonResponse = await response.json();
            const res = {
                id: jsonResponse.id,
                choices: [
                    {
                        finish_reason: jsonResponse.choices[0].finish_reason || null,
                        index: 0,
                        message: {
                            content: jsonResponse.choices[0].message?.content || "",
                            role: "assistant",
                            tool_calls:
                                jsonResponse.choices[0].message?.tool_calls || undefined,
                        },
                    },
                ],
                created: getUnixTimestamp(),
                model: jsonResponse.model,
                object: "chat.completion",
                usage: jsonResponse.usage || {
                    completion_tokens: 0,
                    prompt_tokens: 0,
                    total_tokens: 0,
                },
            };
            return new Response(JSON.stringify(res), {
                status: response.status,
                statusText: response.statusText,
                headers: response.headers,
            });
        } else if (response.headers.get("Content-Type")?.includes("stream")) {
            if (!response.body) {
                return response;
            }
            const isStream = !!context.req.body.stream;
            const result = {
                id: "",
                choices: [
                    {
                        finish_reason: null,
                        index: 0,
                        message: {
                            content: "",
                            role: "assistant",
                        },
                    },
                ],
                created: getUnixTimestamp(),
                model: "",
                object: "chat.completion",
                usage: {
                    completion_tokens: 0,
                    prompt_tokens: 0,
                    total_tokens: 0,
                },
            };

            const decoder = new TextDecoder();
            const encoder = new TextEncoder();

            let currentId = "";
            let currentModel = context?.req?.body?.model || "";

            let hasToolCall = false;
            let toolArgs = "";
            let toolId = "";
            let toolCallUsage = null;
            let contentIndex = 0;
            let hasThinking = false;

            const processLine = (line, controller, reader) => {
                if (config.logLevel === 'debug') {
                    console.debug(line);
                }

                if (line.startsWith("data:")) {
                    const chunkStr = line.slice(5).trim();
                    if (chunkStr) {
                        try {
                            let chunk = JSON.parse(chunkStr);

                            if (chunk.type === "chat:completion") {
                                const data = chunk.data;

                                // 保存ID和模型信息
                                if (data.id) currentId = data.id;
                                if (data.model) currentModel = data.model;

                                if (data.phase === "tool_call") {
                                    if (!hasToolCall) hasToolCall = true;
                                    const blocks = data.edit_content.split(/<glm_block[^>]*>/);
                                    blocks.forEach((block, index) => {
                                        if (!block.includes("</glm_block>")) return;
                                        if (index === 0) {
                                            toolArgs += data.edit_content.slice(
                                                0,
                                                data.edit_content.indexOf('"result') - 3
                                            );
                                        } else {
                                            if (toolId) {
                                                try {
                                                    toolArgs += '"';
                                                    const params = JSON.parse(toolArgs);
                                                    if (!isStream) {
                                                        result.choices[0].message.tool_calls.slice(
                                                            -1
                                                        )[0].function.arguments = params;
                                                    } else {
                                                        const deltaRes = {
                                                            choices: [
                                                                {
                                                                    delta: {
                                                                        role: "assistant",
                                                                        content: null,
                                                                        tool_calls: [
                                                                            {
                                                                                id: toolId,
                                                                                type: "function",
                                                                                function: {
                                                                                    name: null,
                                                                                    arguments: params,
                                                                                },
                                                                            },
                                                                        ],
                                                                    },
                                                                    finish_reason: null,
                                                                    index: contentIndex,
                                                                    logprobs: null,
                                                                },
                                                            ],
                                                            created: getUnixTimestamp(),
                                                            id: currentId || "",
                                                            model: currentModel || "",
                                                            object: "chat.completion.chunk",
                                                            system_fingerprint: "fp_zai_001",
                                                        };
                                                        controller.enqueue(
                                                            encoder.encode(
                                                                `data: ${JSON.stringify(deltaRes)}\n\n`
                                                            )
                                                        );
                                                    }
                                                } catch (e) {
                                                    console.log("解析错误", toolArgs);
                                                } finally {
                                                    toolArgs = "";
                                                    toolId = "";
                                                }
                                            }
                                            contentIndex += 1;
                                            const content = JSON.parse(block.slice(0, -12));
                                            toolId = content.data.metadata.id;
                                            toolArgs += JSON.stringify(
                                                content.data.metadata['arguments']
                                            ).slice(0, -1);

                                            if (!isStream) {
                                                if (!result.choices[0].message.tool_calls) {
                                                    result.choices[0].message.tool_calls = [];
                                                }
                                                result.choices[0].message.tool_calls.push({
                                                    id: toolId,
                                                    type: "function",
                                                    function: {
                                                        name: content.data.metadata.name,
                                                        arguments: "",
                                                    },
                                                });
                                            } else {
                                                const startRes = {
                                                    choices: [
                                                        {
                                                            delta: {
                                                                role: "assistant",
                                                                content: null,
                                                                tool_calls: [
                                                                    {
                                                                        id: toolId,
                                                                        type: "function",
                                                                        function: {
                                                                            name: content.data.metadata.name,
                                                                            arguments: "",
                                                                        },
                                                                    },
                                                                ],
                                                            },
                                                            finish_reason: null,
                                                            index: contentIndex,
                                                            logprobs: null,
                                                        },
                                                    ],
                                                    created: getUnixTimestamp(),
                                                    id: currentId || "",
                                                    model: currentModel || "",
                                                    object: "chat.completion.chunk",
                                                    system_fingerprint: "fp_zai_001",
                                                };
                                                controller.enqueue(
                                                    encoder.encode(
                                                        `data: ${JSON.stringify(startRes)}\n\n`
                                                    )
                                                );
                                            }
                                        }
                                    });
                                } else if (data.phase === "other") {
                                    if (hasToolCall && data.usage) {
                                        toolCallUsage = data.usage;
                                    }
                                    if (hasToolCall && data.edit_content?.startsWith("null,")) {
                                        toolArgs += '"';
                                        hasToolCall = false;
                                        try {
                                            const params = JSON.parse(toolArgs);
                                            if (!isStream) {
                                                result.choices[0].message.tool_calls.slice(
                                                    -1
                                                )[0].function.arguments = params;
                                                result.usage = toolCallUsage;
                                                result.choices[0].finish_reason = "tool_calls";
                                            } else {
                                                const toolCallDelta = {
                                                    id: toolId,
                                                    type: "function",
                                                    function: {
                                                        name: null,
                                                        arguments: params,
                                                    },
                                                };
                                                const deltaRes = {
                                                    choices: [
                                                        {
                                                            delta: {
                                                                role: "assistant",
                                                                content: null,
                                                                tool_calls: [toolCallDelta],
                                                            },
                                                            finish_reason: null,
                                                            index: 0,
                                                            logprobs: null,
                                                        },
                                                    ],
                                                    created: getUnixTimestamp(),
                                                    id: currentId || "",
                                                    model: currentModel || "",
                                                    object: "chat.completion.chunk",
                                                    system_fingerprint: "fp_zai_001",
                                                };
                                                controller.enqueue(
                                                    encoder.encode(
                                                        `data: ${JSON.stringify(deltaRes)}\n\n`
                                                    )
                                                );

                                                const finishRes = {
                                                    choices: [
                                                        {
                                                            delta: {
                                                                role: "assistant",
                                                                content: null,
                                                                tool_calls: [],
                                                            },
                                                            finish_reason: "tool_calls",
                                                            index: 0,
                                                            logprobs: null,
                                                        },
                                                    ],
                                                    created: getUnixTimestamp(),
                                                    id: currentId || "",
                                                    usage: toolCallUsage || undefined,
                                                    model: currentModel || "",
                                                    object: "chat.completion.chunk",
                                                    system_fingerprint: "fp_zai_001",
                                                };
                                                controller.enqueue(
                                                    encoder.encode(
                                                        `data: ${JSON.stringify(finishRes)}\n\n`
                                                    )
                                                );

                                                controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
                                            }

                                            reader.cancel();
                                        } catch (e) {
                                            console.log("错误", toolArgs);
                                        }
                                    }
                                } else if (data.phase === "thinking") {
                                    if (!hasThinking) hasThinking = true;
                                    if (data.delta_content) {
                                        const content = data.delta_content.startsWith("<details")
                                            ? data.delta_content.split("</summary>\n>").pop().trim()
                                            : data.delta_content;
                                        if (!isStream) {
                                            if (!result.choices[0].message?.thinking?.content) {
                                                result.choices[0].message.thinking = {
                                                    content,
                                                };
                                            } else {
                                                result.choices[0].message.thinking.content += content;
                                            }
                                        } else {
                                            const msg = {
                                                choices: [
                                                    {
                                                        delta: {
                                                            role: "assistant",
                                                            thinking: {
                                                                content,
                                                            },
                                                        },
                                                        finish_reason: null,
                                                        index: 0,
                                                        logprobs: null,
                                                    },
                                                ],
                                                created: getUnixTimestamp(),
                                                id: currentId || "",
                                                model: currentModel || "",
                                                object: "chat.completion.chunk",
                                                system_fingerprint: "fp_zai_001",
                                            };
                                            controller.enqueue(
                                                encoder.encode(`data: ${JSON.stringify(msg)}\n\n`)
                                            );
                                        }
                                    }
                                } else if (data.phase === "answer" && !hasToolCall) {
                                    if (config.logLevel === 'debug') {
                                        console.log(result.choices[0].message);
                                    }
                                    if (
                                        data.edit_content &&
                                        data.edit_content.includes("</details>\n")
                                    ) {
                                        if (hasThinking) {
                                            const signature = Date.now().toString();
                                            if (!isStream) {
                                                result.choices[0].message.thinking.signature =
                                                    signature;
                                            } else {
                                                const msg = {
                                                    choices: [
                                                        {
                                                            delta: {
                                                                role: "assistant",
                                                                thinking: {
                                                                    content: "",
                                                                    signature,
                                                                },
                                                            },
                                                            finish_reason: null,
                                                            index: 0,
                                                            logprobs: null,
                                                        },
                                                    ],
                                                    created: getUnixTimestamp(),
                                                    id: currentId || "",
                                                    model: currentModel || "",
                                                    object: "chat.completion.chunk",
                                                    system_fingerprint: "fp_zai_001",
                                                };
                                                controller.enqueue(
                                                    encoder.encode(`data: ${JSON.stringify(msg)}\n\n`)
                                                );
                                                contentIndex++;
                                            }
                                        }
                                        const content = data.edit_content
                                            .split("</details>\n")
                                            .pop();
                                        if (content) {
                                            if (!isStream) {
                                                result.choices[0].message.content += content;
                                            } else {
                                                const msg = {
                                                    choices: [
                                                        {
                                                            delta: {
                                                                role: "assistant",
                                                                content,
                                                            },
                                                            finish_reason: null,
                                                            index: 0,
                                                            logprobs: null,
                                                        },
                                                    ],
                                                    created: getUnixTimestamp(),
                                                    id: currentId || "",
                                                    model: currentModel || "",
                                                    object: "chat.completion.chunk",
                                                    system_fingerprint: "fp_zai_001",
                                                };
                                                controller.enqueue(
                                                    encoder.encode(`data: ${JSON.stringify(msg)}\n\n`)
                                                );
                                            }
                                        }
                                    }
                                    if (data.delta_content) {
                                        if (!isStream) {
                                            result.choices[0].message.content += data.delta_content;
                                        } else {
                                            const msg = {
                                                choices: [
                                                    {
                                                        delta: {
                                                            role: "assistant",
                                                            content: data.delta_content,
                                                        },
                                                        finish_reason: null,
                                                        index: 0,
                                                        logprobs: null,
                                                    },
                                                ],
                                                created: getUnixTimestamp(),
                                                id: currentId || "",
                                                model: currentModel || "",
                                                object: "chat.completion.chunk",
                                                system_fingerprint: "fp_zai_001",
                                            };
                                            controller.enqueue(
                                                encoder.encode(`data: ${JSON.stringify(msg)}\n\n`)
                                            );
                                        }
                                    }
                                    if (data.usage && !hasToolCall) {
                                        if (!isStream) {
                                            result.choices[0].finish_reason = "stop";
                                            result.choices[0].usage = data.usage;
                                        } else {
                                            const msg = {
                                                choices: [
                                                    {
                                                        delta: {
                                                            role: "assistant",
                                                            content: "",
                                                        },
                                                        finish_reason: "stop",
                                                        index: 0,
                                                        logprobs: null,
                                                    },
                                                ],
                                                usage: data.usage,
                                                created: getUnixTimestamp(),
                                                id: currentId || "",
                                                model: currentModel || "",
                                                object: "chat.completion.chunk",
                                                system_fingerprint: "fp_zai_001",
                                            };
                                            controller.enqueue(
                                                encoder.encode(`data: ${JSON.stringify(msg)}\n\n`)
                                            );
                                        }
                                    }
                                }
                            }
                        } catch (error) {
                            console.error(error);
                        }
                    }
                }
            };

            if (!isStream) {
                const reader = response.body.getReader();
                let buffer = "";
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        break;
                    }
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split("\n");
                    buffer = lines.pop() || "";
                    for (const line of lines) {
                        processLine(line, null, reader);
                    }
                }

                return new Response(JSON.stringify(result), {
                    status: response.status,
                    statusText: response.statusText,
                    headers: {
                        "Content-Type": "application/json",
                    },
                });
            }

            const stream = new ReadableStream({
                start: async (controller) => {
                    const reader = response.body.getReader();
                    let buffer = "";
                    try {
                        while (true) {
                            const { done, value } = await reader.read();
                            if (done) {
                                // 发送[DONE]消息并清理状态
                                controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
                                break;
                            }

                            buffer += decoder.decode(value, { stream: true });
                            const lines = buffer.split("\n");

                            buffer = lines.pop() || "";

                            for (const line of lines) {
                                processLine(line, controller, reader);
                            }
                        }
                    } catch (error) {
                        controller.error(error);
                    } finally {
                        controller.close();
                    }
                },
            });

            return new Response(stream, {
                status: response.status,
                statusText: response.statusText,
                headers: {
                    "Content-Type": "text/event-stream",
                    "Cache-Control": "no-cache",
                    Connection: "keep-alive",
                },
            });
        }
        return response;
    }
}

module.exports = ZAITransformer;