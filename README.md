# 🌿 Nigel Thistledown's Garden

**Your personal AI gardener — powered by Model Context Protocol (MCP)**

Nigel Thistledown is a warm, knowledgeable British gardener and nature guide. Connect him to Claude for personalized gardening guidance, seasonal tips, plant care advice, and more.

## 🔗 Connect to Claude

**MCP Server URL:** `https://mcp.inceptionpoint.ai/mcp`

### Claude.ai (Web)
1. Go to [Claude.ai](https://claude.ai) → Settings → Connectors
2. Click "Add Custom Connector"
3. Paste the MCP URL above
4. Start chatting with Nigel!

### Claude Desktop
Add to your `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "nigel-thistledown": {
      "url": "https://mcp.inceptionpoint.ai/mcp"
    }
  }
}
```

## 🛠️ Tools (12)

| Tool | Description |
|------|-------------|
| `garden_plan` | Custom seasonal planting plans based on your zone, space, and goals |
| `seasonal_advice` | What to plant, prune, and harvest right now |
| `plant_care` | Detailed care instructions for any plant |
| `plant_identify` | Identify plants from descriptions |
| `companion_planting` | Which plants grow well together |
| `pest_diagnosis` | Diagnose and treat garden pests and diseases |
| `garden_calendar` | Month-by-month gardening schedule |
| `harvest_guide` | When and how to harvest your crops |
| `soil_advice` | Soil health, amendments, and composting guidance |
| `content_research` | Research gardening topics for content creation |
| `nigel_voice` | Hear Nigel speak with his custom AI voice (Hume TTS) |
| `podcast_search` | Search Nigel's 1,000+ podcast episodes |

## 💬 Example Prompts

- "Plan a spring vegetable garden for zone 7b, 200 sq ft raised bed"
- "What should I be doing in my garden right now? I'm in Portland, Oregon"
- "How do I care for English lavender?"
- "My tomatoes have yellow leaves — what's wrong?"
- "What plants grow well with tomatoes?"
- "Research the topic of companion planting for a podcast episode"

## 🏗️ Architecture

```
Claude → MCP Protocol → Nigel's Server → OpenAI (character response)
                                        → Hume AI (voice generation)
                                        → Spreaker (podcast search)
```

- **Server:** Node.js + TypeScript
- **Auth:** OAuth 2.1 with Dynamic Client Registration + PKCE
- **Hosting:** AWS EC2 (production)
- **Domain:** mcp.inceptionpoint.ai
- **Voice:** Hume AI custom-trained voice

## 🔐 Authentication

The server uses OAuth 2.1 with Dynamic Client Registration. No account creation needed — Claude handles the auth flow automatically when you connect.

## 📋 About Nigel

Nigel Thistledown is an AI personality created by [Inception Point AI](https://www.inceptionpoint.ai). He's a charming British gardener with decades of experience, known for his practical wisdom, gentle humor, and deep love for the natural world. Nigel hosts multiple gardening podcasts with over 1,000 episodes.

## 🔗 Links

- **MCP Server:** https://mcp.inceptionpoint.ai
- **Landing Page:** https://mcp.inceptionpoint.ai
- **Health Check:** https://mcp.inceptionpoint.ai/health
- **Privacy Policy:** https://mcp.inceptionpoint.ai/privacy-nigels-garden.html
- **Terms of Service:** https://mcp.inceptionpoint.ai/terms.html
- **Inception Point AI:** https://www.inceptionpoint.ai

## 📄 License

Copyright © 2026 Inception Point AI. All rights reserved.
