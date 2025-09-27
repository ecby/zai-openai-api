async function getToken() {
    return fetch("https://chat.z.ai/api/v1/auths/", {
        headers: {
            "User-Agent":
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
            Referer: "https://chat.z.ai/",
        },
    })
        .then((res) => res.json())
        .then((res) => res.token);
}

async function getTokensBatch(count = 10) {
    console.log(`开始获取 ${count} 个 tokens...`);
    const tokens = [];

    for (let i = 0; i < count; i++) {
        try {
            const token = await getToken();
            tokens.push(token);
            console.log(token);

            // 添加小延迟避免请求过快
            await new Promise(resolve => setTimeout(resolve, 100));
        } catch (error) {
            console.error(`获取第 ${i + 1} 个 token 失败:`, error.message);
        }
    }

    console.log(`\n成功获取 ${tokens.length} 个 tokens`);
    return tokens;
}

// 从命令行参数获取数量，默认10个
const count = process.argv[2] ? parseInt(process.argv[2]) : 10;

// 执行批量获取
getTokensBatch(count).catch(error => {
    console.error('批量获取失败:', error);
    process.exit(1);
});