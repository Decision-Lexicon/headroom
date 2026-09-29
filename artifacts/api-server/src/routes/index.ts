import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import headroomRouter from "./headroom";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(headroomRouter);

export default router;
