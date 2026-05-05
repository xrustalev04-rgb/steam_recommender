import { Router, type IRouter } from "express";
import healthRouter from "./health";
import steamRouter from "./steam";
import recommendationsRouter from "./recommendations";
import favoritesRouter from "./favorites";

const router: IRouter = Router();

router.use(healthRouter);
router.use(steamRouter);
router.use(recommendationsRouter);
router.use(favoritesRouter);

export default router;
