// Adapted from SillyTavern c96a1d0c6a8fccf458591829146f9df4acea4d9f, public/scripts/variables.js, AGPLv3.
// Original mathematical callbacks; state access is supplied by Starlight.
import {convertValueType,isFalseBoolean,withVariables,state,checkName} from './bridge.js';
function resolveVariable(name,scope=null){if(scope?.existsVariable(name))return scope.getVariable(name);const r=state();return r.vars.has(name)?r.vars.get(name):r.persistent.global.has(name)?r.persistent.global.get(name):name}
function parseNumericSeries(value, scope = null) {
    if (typeof value === 'number') {
        return [value];
    }

    /** @type {(string|number)[]} */
    let values = Array.isArray(value) ? value : value.split(' ');

    // If an array of strings was provided as the only value, convert it to an array
    if (values.length === 1 && typeof values[0] === 'string') {
        if (values[0].startsWith('[')) {
            // JSON-style array
            values = convertValueType(values[0], 'array');
            if(!Array.isArray(values)||values.length>4096)throw Error('Numeric list limit');
        } else {
            // Space-separated string
            values = values[0].split(' ');
        }
    }

    if(values.length>4096)throw Error('Numeric list limit');
    const array = values.map(i => typeof i === 'string' ? i.trim() : i)
        .filter(i => i !== '')
        .map(i => isNaN(Number(i)) ? Number(resolveVariable(String(i), scope)) : Number(i))
        .filter(i => !isNaN(i));

    return array;
}

function performOperation(value, operation, singleOperand = false, scope = null) {
    function getResult() {
        if (!value) {
            return 0;
        }

        const array = parseNumericSeries(value, scope);

        if (array.length === 0) {
            return 0;
        }

        const result = singleOperand ? operation(array[0]) : operation(array);

        if (isNaN(result)) {
            return 0;
        }

        return result;
    }

    const result = getResult();
    return String(result);
}

function addValuesCallback(args, value) {
    return performOperation(value, (array) => array.reduce((a, b) => a + b, 0), false, args._scope);
}

function mulValuesCallback(args, value) {
    return performOperation(value, (array) => array.reduce((a, b) => a * b, 1), false, args._scope);
}

function minValuesCallback(args, value) {
    return performOperation(value, (array) => Math.min(...array), false, args._scope);
}

function maxValuesCallback(args, value) {
    return performOperation(value, (array) => Math.max(...array), false, args._scope);
}

function subValuesCallback(args, value) {
    return performOperation(value, (array) => array.reduce((a, b) => a - b, array.shift() ?? 0), false, args._scope);
}

function divValuesCallback(args, value) {
    return performOperation(value, (array) => {
        if (array[1] === 0) {
            console.warn('Division by zero.');
            return 0;
        }
        return array[0] / array[1];
    }, false, args._scope);
}

function modValuesCallback(args, value) {
    return performOperation(value, (array) => {
        if (array[1] === 0) {
            console.warn('Division by zero.');
            return 0;
        }
        return array[0] % array[1];
    }, false, args._scope);
}

function powValuesCallback(args, value) {
    return performOperation(value, (array) => Math.pow(array[0], array[1]), false, args._scope);
}

function sinValuesCallback(args, value) {
    return performOperation(value, Math.sin, true, args._scope);
}

function cosValuesCallback(args, value) {
    return performOperation(value, Math.cos, true, args._scope);
}

function logValuesCallback(args, value) {
    return performOperation(value, Math.log, true, args._scope);
}

function roundValuesCallback(args, value) {
    return performOperation(value, Math.round, true, args._scope);
}

function absValuesCallback(args, value) {
    return performOperation(value, Math.abs, true, args._scope);
}

function sqrtValuesCallback(args, value) {
    return performOperation(value, Math.sqrt, true, args._scope);
}

function lenValuesCallback(value) {
    let parsedValue = value;
    try {
        parsedValue = JSON.parse(value);
    } catch {
        // could not parse
    }
    if (Array.isArray(parsedValue)) {
        return parsedValue.length;
    }
    switch (typeof parsedValue) {
        case 'string':
            return parsedValue.length;
        case 'object':
            return parsedValue===null?0:Object.keys(parsedValue).length;
        case 'number':
            return String(parsedValue).length;
        default:
            return 0;
    }
}

function randValuesCallback(from, to, args) {
    const range = to - from;
    const value = from + Math.random() * range;
    if (args.round == 'round') {
        return Math.round(value);
    }
    if (args.round == 'ceil') {
        return Math.ceil(value);
    }
    if (args.round == 'floor') {
        return Math.floor(value);
    }
    return value;
}

function customSortComparitor(a, b) {
    if (typeof a != typeof b) {
        a = typeof a;
        b = typeof b;
    }
    return a > b ? 1 : a < b ? -1 : 0;
}

function sortArrayObjectCallback(args, value) {
    let parsedValue;
    if (typeof value == 'string') {
        try {
            parsedValue = JSON.parse(value);
        } catch {
            // return the original input if it was invalid
            return value;
        }
    } else {
        parsedValue = value;
    }
    if (Array.isArray(parsedValue)) {
        // always sort lists by value
        parsedValue.sort(customSortComparitor);
    } else if (parsedValue!==null && typeof parsedValue == 'object') {
        let keysort = args.keysort;
        if (isFalseBoolean(keysort)) {
            parsedValue = Object.keys(parsedValue).sort(function (a, b) { return customSortComparitor(parsedValue[a], parsedValue[b]); });
        } else {
            parsedValue = Object.keys(parsedValue).sort(customSortComparitor);
        }
    }
    return JSON.stringify(parsedValue);
}


export function registerAlchemist(add){
 for(const [name,callback] of Object.entries({add:addValuesCallback,mul:mulValuesCallback,min:minValuesCallback,max:maxValuesCallback,sub:subValuesCallback,div:divValuesCallback,mod:modValuesCallback,pow:powValuesCallback,sin:sinValuesCallback,cos:cosValuesCallback,log:logValuesCallback,round:roundValuesCallback,abs:absValuesCallback,sqrt:sqrtValuesCallback}))add(name,callback,{splitUnnamedArgument:true});
 add('len',(_,v)=>String(lenValuesCallback(v)),{aliases:['length']});
 add('sort',sortArrayObjectCallback);
 add('rand',(args,value)=>String(randValuesCallback(Number(args.from??0),Number(args.to??(value||1)),args)));
 add('upper',(_,v)=>typeof v==='string'?v.toUpperCase():'',{aliases:['uppercase','to-upper']});
 add('lower',(_,v)=>typeof v==='string'?v.toLowerCase():'',{aliases:['lowercase','to-lower']});
 add('substr',(a,v)=>typeof v==='string'?v.slice(Number(a.start),a.end===undefined?undefined:Number(a.end)):'',{aliases:['substring']});
 add('replace',(a,v)=>{if(!a.pattern)throw Error('pattern required');if(a.mode&&a.mode!=='literal')throw Error('Regex replacement not available in this stage');const source=String(v),pattern=String(a.pattern),replacement=String(a.replacer??'');if(source.length+Math.ceil(source.length/pattern.length)*replacement.length>100000)throw Error('Script value limit');return source.replaceAll(pattern,replacement)},{aliases:['re']});
}
