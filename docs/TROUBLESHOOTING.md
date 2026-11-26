# Troubleshooting

Common issues and solutions for LLM Check.

## Quick Diagnosis

```bash
# Test API authentication
node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT

# Full feature test
node tools/test-all-features.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL

# Diagnose thinking support
node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL

# Test endpoint logic
node tools/test-endpoint-logic.mjs
```

## Common Issues

### 403 Forbidden

**Symptoms:**
- API returns 403 status code
- Error message: "Authentication failed" or "Invalid API key"

**Causes:**
1. Invalid or expired API key
2. API key doesn't have required permissions
3. Endpoint requires different authentication format
4. Rate limiting or quota exceeded

**Solutions:**

1. **Verify API Key:**
   ```bash
   node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT
   ```

2. **Check Key Format:**
   - Claude: `sk-ant-...`
   - OpenAI: `sk-...`
   - Gemini: Usually project/API key

3. **Enable Debug Logging:**
   ```bash
   DEBUG_REQUESTS=1 node app.mjs
   ```
   Check full request/response in console.

4. **Test with Official Endpoint:**
   Try leaving endpoint blank to use official API. If that works, your proxy has an issue.

5. **Check Permissions:**
   Ensure API key has access to the specific model you're testing.

---

### Thinking Inconclusive

**Symptoms:**
- Thinking test shows "inconclusive" status
- Message: "No thinking block or thinking_tokens found"

**Causes:**
1. Proxy doesn't support extended thinking
2. Model doesn't support extended thinking
3. Thinking config disabled
4. Response format doesn't include thinking blocks

**Solutions:**

1. **Run Diagnostic:**
   ```bash
   node tools/diagnose-thinking.mjs YOUR_API_KEY YOUR_ENDPOINT YOUR_MODEL
   ```

2. **Check Model Support:**
   Extended thinking is only available on specific Claude models (Opus, Sonnet 4+).

3. **Verify Thinking Config:**
   - Open Advanced Settings in UI
   - Ensure thinking is enabled for Claude protocol
   - Check thinking budget is set (e.g., 10000 tokens)

4. **Test Official Endpoint:**
   Leave endpoint blank and test with official API. If that works, your proxy strips thinking blocks.

5. **Disable Test (Workaround):**
   If proxy doesn't support thinking:
   - Open Advanced Settings
   - Uncheck "thinking" and "thinking_context" tests
   - Continue with other tests

---

### Task Stuck

**Symptoms:**
- Task shows "running" but no progress
- Spinner keeps spinning
- No error message

**Causes:**
1. API endpoint not responding
2. Network timeout
3. Server error not reported
4. Browser tab backgrounded (fetch suspended)

**Solutions:**

1. **Cancel Task:**
   Click "Cancel Task" button in UI.

2. **Check Server Logs:**
   Look for errors in terminal where `node app.mjs` is running.

3. **Increase Timeout:**
   - Open Advanced Settings
   - Increase request timeout (default: 120s)
   - Retry

4. **Test Endpoint Manually:**
   ```bash
   node tools/test-claude-auth.mjs YOUR_API_KEY YOUR_ENDPOINT
   ```

5. **Restart Server:**
   If cancel doesn't work:
   - Stop server (Ctrl+C)
   - Restart: `node app.mjs`

---

### Cannot Start New Test

**Symptoms:**
- "Start Test" button disabled
- Error: "任务队列已满" (Task queue full)

**Cause:**
Too many concurrent tasks (exceeds `MAX_CONCURRENT_TASKS` limit).

**Solutions:**

1. **Wait for Completion:**
   Let running tests finish, then retry.

2. **Cancel Running Tests:**
   Go to History page or use cancel button.

3. **Increase Concurrency:**
   ```bash
   MAX_CONCURRENT_TASKS=5 node app.mjs
   ```

4. **Check Stuck Tasks:**
   Restart server to clear stuck tasks.

---

### Report Not Found (404)

**Symptoms:**
- History page shows record
- Download button returns 404
- Error: "报告未找到"

**Causes:**
1. Report file deleted or moved
2. Task was cancelled before completion
3. Task failed and didn't save report
4. File permissions issue

**Solutions:**

1. **Check File Exists:**
   ```bash
   ls -l output/YYYYMMDD/YYYYMMDD_uuid/report.json
   ```

2. **Check Task State:**
   Only "complete" tasks have full reports. "cancelled" and "error" tasks may have partial or no reports.

3. **Check Permissions:**
   ```bash
   chmod 700 output
   chmod 600 output/*/*/report.json
   ```

4. **Re-run Test:**
   If report is lost, run the test again.

---

### Token Count Mismatch

**Symptoms:**
- Token consensus shows "fail"
- Different channels report different token counts for same input

**Expected Behavior:**
This is often the actual issue you're trying to detect! Token count mismatches can indicate:
- Proxy is modifying requests
- Proxy is using different tokenizer
- Model substitution

**Diagnosis:**

1. **Check Consensus:**
   - Need at least 3 channels for consensus
   - Majority (>50%) forms consensus value

2. **Compare with Baseline:**
   - Set baseline values in Advanced Settings
   - Single channel can validate against baseline

3. **Test Official Endpoint:**
   Add channel with blank endpoint (uses official API) as reference.

4. **Check Comparison Model:**
   If channels use same underlying model, set "comparison model" to merge them.

**This is a feature, not a bug!** Token consensus helps detect problematic proxies.

---

### Endpoint Auto-Complete Not Working

**Symptoms:**
- Endpoint field shows unexpected value
- API calls fail with wrong URL

**How Auto-Complete Works:**

1. **Empty** → Official default
   - Claude: `https://api.anthropic.com/v1/messages`
   - OpenAI: `https://api.openai.com/v1/chat/completions`
   - Gemini: `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`

2. **Domain Only** → Protocol path appended
   - Input: `https://api.example.com`
   - Claude: `https://api.example.com/v1/messages`
   - OpenAI: `https://api.example.com/v1/chat/completions`

3. **Full Path** → Used as-is
   - Input: `https://api.example.com/custom/path`
   - Output: `https://api.example.com/custom/path`

**Solutions:**

1. **Test Logic:**
   ```bash
   node tools/test-endpoint-logic.mjs
   ```

2. **Use Full Path:**
   Always specify complete URL including path if auto-complete is confusing.

3. **Check Protocol:**
   Auto-complete depends on selected protocol (Claude/Gemini/OpenAI).

---

### Cache Tests Failing

**Symptoms:**
- Cache write shows no `cache_creation_input_tokens`
- Cache read shows no `cache_read_input_tokens`
- Tests marked as "unsupported" or "inconclusive"

**Causes:**
1. Model doesn't support prompt caching
2. Endpoint/proxy doesn't support caching
3. Cache not enabled in API settings

**Solutions:**

1. **Check Model Support:**
   - Claude: Sonnet 3.5, Opus 3.5+
   - Gemini: Context caching available on some models
   - OpenAI: Prompt caching in beta

2. **Test Official Endpoint:**
   Use blank endpoint to test with official API.

3. **Check API Account:**
   Some cache features require specific API access level.

4. **Disable Tests (Workaround):**
   If proxy doesn't support caching:
   - Uncheck "cache_write" and "cache_read_multiround"
   - Continue with other tests

---

### Browser Console Errors

**Symptoms:**
- UI not updating
- Buttons not working
- JavaScript errors in console

**Solutions:**

1. **Hard Refresh:**
   - Windows/Linux: Ctrl+Shift+R
   - Mac: Cmd+Shift+R

2. **Clear Cache:**
   Clear browser cache and reload.

3. **Check Browser:**
   Use modern browser (Chrome 90+, Firefox 88+, Safari 14+).

4. **Check Network Tab:**
   Look for failed API calls or CORS errors.

---

### High Memory Usage

**Symptoms:**
- Server uses excessive RAM
- System becomes slow
- Out of memory errors

**Causes:**
1. Too many concurrent tasks/channels
2. Large reports accumulating
3. Memory leak (rare)

**Solutions:**

1. **Reduce Concurrency:**
   ```bash
   MAX_CONCURRENT_TASKS=1 MAX_CONCURRENT_CHANNELS=3 node app.mjs
   ```

2. **Clean Old Reports:**
   ```bash
   # Delete reports older than 30 days
   find output/ -type d -mtime +30 -delete
   
   # Keep only last 100 reports
   ls -t output/*/* | tail -n +101 | xargs rm -rf
   ```

3. **Restart Server:**
   Restart periodically if running 24/7.

---

### Port Already in Use

**Symptoms:**
- Error: "EADDRINUSE: address already in use"
- Server won't start

**Solutions:**

1. **Use Different Port:**
   ```bash
   PORT=8080 node app.mjs
   ```

2. **Kill Existing Process:**
   ```bash
   # Find process
   lsof -i :3000
   
   # Kill it
   kill -9 <PID>
   ```

3. **Check Other Services:**
   Another application might be using port 3000.

---

## Debug Mode

Enable detailed logging:

```bash
DEBUG_REQUESTS=1 node app.mjs
```

This shows:
- Full request bodies
- Response headers
- Response bodies (truncated)
- Timing information
- Error stack traces

**Warning:** May expose API keys in logs. Only use for debugging.

---

## Getting More Help

1. **Review Requirements:**
   Check [REQUIREMENTS.md](REQUIREMENTS.md) for feature limitations.

2. **Check Updates:**
   See [CHANGES.md](CHANGES.md) for recent changes and known issues.

3. **Test with CLI Tools:**
   Use tools in `tools/` directory for isolated testing.

4. **Enable Debug Logging:**
   Set `DEBUG_REQUESTS=1` and review logs.

5. **Check File Permissions:**
   Ensure output directory is writable (700).

---

## Known Limitations

1. **Token Consensus:**
   - Can only detect tokenizer changes, not same-family model substitution
   - Requires 3+ channels for consensus
   - Use capability tests (thinking, tools) to detect model substitution

2. **Thinking Detection:**
   - Relies on response format
   - Some proxies may strip thinking blocks
   - Gemini uses different format

3. **Cache Validation:**
   - Based on API-reported usage
   - Actual billing may differ
   - Check account billing for confirmation

4. **Concurrency:**
   - High concurrency may trigger rate limits
   - Adjust based on API quotas

---

**Last Updated**: 2024-11-25
