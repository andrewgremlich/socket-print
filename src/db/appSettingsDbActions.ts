import { db } from "./db";
import type { ProvelPrintSettings } from "./types";

type SettingName = keyof ProvelPrintSettings;

const setting = (name: SettingName) =>
	db.appSettings.where("name").equals(name);

const getNumber = async (name: SettingName) =>
	Number((await setting(name).first()).value);

const getBoolean = async (name: SettingName) =>
	Boolean((await setting(name).first())?.value);

const set = (name: SettingName, value: number | boolean) =>
	setting(name).modify({ value });

// Mesh placement

export const getLockDepth = () => getNumber("lockDepth");

export const updateTranslateValues = async (
	x: number,
	y: number,
	z: number,
) => {
	await Promise.all([
		set("translateX", x),
		set("translateY", y),
		set("translateZ", z),
	]);
};

export const getTranslateValues = async () => ({
	x: await getNumber("translateX"),
	y: await getNumber("translateY"),
	z: await getNumber("translateZ"),
});

export const updateRotateValues = async (x: number, y: number, z: number) => {
	await Promise.all([set("rotateX", x), set("rotateY", y), set("rotateZ", z)]);
};

export const getRotateValues = async () => ({
	x: await getNumber("rotateX"),
	y: await getNumber("rotateY"),
	z: await getNumber("rotateZ"),
});

// Slicing and G-code

export const getCircularSegments = () => getNumber("circularSegments");
export const setCircularSegments = (value: number) =>
	set("circularSegments", value);

export const getStartingCupLayerHeight = () =>
	getNumber("startingCupLayerHeight");
export const setStartingCupLayerHeight = (value: number) =>
	set("startingCupLayerHeight", value);

export const getLineWidthAdjustment = () => getNumber("lineWidthAdjustment");
export const setLineWidthAdjustment = (value: number) =>
	set("lineWidthAdjustment", value);

export const getSecondsPerLayer = () => getNumber("secondsPerLayer");
export const setSecondsPerLayer = (value: number) =>
	set("secondsPerLayer", value);

export const getUseSecondsPerLayer = () => getBoolean("useSecondsPerLayer");
export const setUseSecondsPerLayer = (value: boolean) =>
	set("useSecondsPerLayer", value);

export const getConstantSpeed = () => getNumber("constantSpeed");
export const setConstantSpeed = (value: number) => set("constantSpeed", value);

export const getEPerRevolution = () => getNumber("ePerRevolution");
export const setEPerRevolution = (value: number) =>
	set("ePerRevolution", value);

export const getFanSpeed = () => getNumber("fanSpeed");
export const setFanSpeed = (value: number) => set("fanSpeed", value);

export const getUseOutputCorrection = () => getBoolean("useOutputCorrection");
export const setUseOutputCorrection = (value: boolean) =>
	set("useOutputCorrection", value);

export const getUseFlowLimit = () => getBoolean("useFlowLimit");
export const setUseFlowLimit = (value: boolean) => set("useFlowLimit", value);

// Cup

export const getCupTransitionSpeed = () => getNumber("cupTransitionSpeed");
export const setCupTransitionSpeed = (value: number) =>
	set("cupTransitionSpeed", value);

export const getCupHeaterHoldTime = () => getNumber("cupHeaterHoldTime");
export const setCupHeaterHoldTime = (value: number) =>
	set("cupHeaterHoldTime", value);

export const getCupHeaterTemperatureTolerance = () =>
	getNumber("cupHeaterTemperatureTolerance");
export const setCupHeaterTemperatureTolerance = (value: number) =>
	set("cupHeaterTemperatureTolerance", value);

// Test cylinder

export const getTestCylinderHeight = () => getNumber("testCylinderHeight");
export const setTestCylinderHeight = (value: number) =>
	set("testCylinderHeight", value);

export const getTestCylinderInnerDiameter = () =>
	getNumber("testCylinderInnerDiameter");
export const setTestCylinderInnerDiameter = (value: number) =>
	set("testCylinderInnerDiameter", value);
