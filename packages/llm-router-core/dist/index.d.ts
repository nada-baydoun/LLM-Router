export type RouterOptions = {
    apiKey: string;
    baseURL?: string;
    referer?: string;
    title?: string;
};
export type RouteParams = {
    message: string;
    fastMode?: boolean;
};
export type RouteResult = {
    model: string;
};
/**
 * Create a router instance backed by OpenRouter (via OpenAI SDK).
 */
export declare function createLLMRouter(opts: RouterOptions): {
    /**
     * Route a message to the best model. Returns { model }.
     */
    route(params: RouteParams): Promise<RouteResult>;
};
export default createLLMRouter;
