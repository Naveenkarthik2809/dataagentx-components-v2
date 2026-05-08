# Tasks

## Task 1: Add Shared Option Constants

- [x] 1.1 Add `SHARED_STORAGE_OPTIONS` constant with options: Local, S3, GCS, Azure Blob, SFTP
- [x] 1.2 Add `SHARED_HTTP_METHOD_OPTIONS` constant with options: GET, POST, PUT, PATCH, DELETE
- [x] 1.3 Add `SHARED_AGGREGATE_FUNCTION_OPTIONS` constant with options: SUM, COUNT, AVG, MIN, MAX
- [x] 1.4 Add `SHARED_WRITE_MODE_OPTIONS` constant with options: Append, Overwrite
- [x] 1.5 Add `SHARED_AUTH_METHOD_OPTIONS` constant with options: OAuth 2.0, Service Account, API Key

## Task 2: Implement Prepare Category Schemas (12 schemas)

- [x] 2.1 Add `dataCleansingSchema` with fields: targetColumns, cleansingOperation, nullHandling, applyToAllStrings
- [x] 2.2 Add `dataMaskingSchema` with fields: targetColumns, maskingStrategy, maskCharacter, preserveFormat
- [x] 2.3 Add `deduplicateSchema` with fields: keyColumns, keepStrategy, orderByColumn, caseSensitive
- [x] 2.4 Add `prepareFilterSchema` with fields: filterColumn, operator, filterValue, caseInsensitive
- [x] 2.5 Add `findDuplicatesSchema` with fields: comparisonColumns, similarityThreshold, matchMode, outputMode
- [x] 2.6 Add `generateRowsSchema` with fields: rowCount, generationMode, startValue, increment, seed
- [x] 2.7 Add `limitSchema` with fields: maxRows, offset, percentageBased, percentage
- [x] 2.8 Add `multiColumnEditSchema` with fields: targetColumns, editOperation, operationValue
- [x] 2.9 Add `multiColumnRenameSchema` with fields: renameMode, findPattern, replacePattern, preview
- [x] 2.10 Add `orderBySchema` with fields: sortColumn, sortDirection, nullPosition, secondarySortColumn
- [x] 2.11 Add `recordIdSchema` with fields: outputColumn, idFormat, startValue, resetOnGroup, groupColumn
- [x] 2.12 Add `reformatSchema` with fields: targetColumn, formatExpression, outputColumnName, outputDataType

## Task 3: Implement Join/Parse Category Schemas (6 schemas)

- [x] 3.1 Add `exceptSchema` with fields: matchMode, comparisonColumns, distinctOnly
- [x] 3.2 Add `intersectSchema` with fields: matchMode, comparisonColumns, distinctOnly
- [x] 3.3 Add `unionSchema` with fields: unionMode, columnAlignment, fillMissingWithNull
- [x] 3.4 Add `unionByNameSchema` with fields: caseSensitiveMatching, missingColumnHandling, strictTypeMatching
- [x] 3.5 Add `regexSchema` with fields: sourceColumn, regexPattern, captureGroupNames, outputMode, globalMatch
- [x] 3.6 Add `textToColumnsSchema` with fields: sourceColumn, delimiter, outputColumnCount, outputColumnPrefix, trimResults

## Task 4: Implement Logic Category Schemas (12 schemas)

- [x] 4.1 Add `andSchema` with fields: description, timeout
- [x] 4.2 Add `endFailureSchema` with fields: failureMessage, errorCode
- [x] 4.3 Add `endSuccessSchema` with fields: successMessage, sendNotification
- [x] 4.4 Add `fileIteratorSchema` with fields: filePathPattern, storageLocation, fileTypeFilter, recursive, variableName
- [x] 4.5 Add `fixedIteratorSchema` with fields: valuesList, variableName, trimValues
- [x] 4.6 Add `gridIteratorSchema` with fields: startValue, endValue, step, variableName
- [x] 4.7 Add `ifSchema` with fields: conditionExpression, conditionType, description
- [x] 4.8 Add `loopIteratorSchema` with fields: variableName, startValue, endValue, step, breakCondition
- [x] 4.9 Add `orSchema` with fields: description, timeout
- [x] 4.10 Add `retrySchema` with fields: maxAttempts, delaySeconds, backoffStrategy, retryCondition
- [x] 4.11 Add `startSchema` with fields: pipelineDescription, scheduleExpression
- [x] 4.12 Add `tableIteratorSchema` with fields: sourceQuery, variableName, batchSize, filterCondition

## Task 5: Implement Action Category Schemas (18 schemas)

- [x] 5.1 Add `alterWarehouseSchema` with fields: warehouseName, operation, warehouseSize (visibleWhen operation=resize)
- [x] 5.2 Add `assertExternalTableSchema` with fields: database, schema, tableName, expectedColumnCount
- [x] 5.3 Add `assertScalarVariablesSchema` with fields: variableName, expectedValue, comparisonOperator, failMessage
- [x] 5.4 Add `assertTableSchema` with fields: database, schema, tableName, assertionType, expectedValue
- [x] 5.5 Add `azureQueueStorageMessageSchema` with fields: queueName, messageBody, timeToLive, visibilityTimeout
- [x] 5.6 Add `cloudPubSubSchema` with fields: projectId, topicName, messageBody, attributes
- [x] 5.7 Add `cloudwatchPublishSchema` with fields: namespace, metricName, metricValue, dimensions, unit
- [x] 5.8 Add `createFileFormatSchema` with fields: formatName, formatType, compression, fieldDelimiter, recordDelimiter (with visibleWhen)
- [x] 5.9 Add `printVariablesSchema` with fields: variableNames, outputFormat
- [x] 5.10 Add `pythonPushdownSchema` with fields: scriptCode, pythonVersion, packages, timeout
- [x] 5.11 Add `runOrchestrationSchema` with fields: pipelineName, waitForCompletion, timeout
- [x] 5.12 Add `runSharedPipelineSchema` with fields: sharedPipelineName, parameters, waitForCompletion
- [x] 5.13 Add `actionRunTransformationSchema` with fields: transformationPipeline, waitForCompletion
- [x] 5.14 Add `sendEmailSchema` with fields: recipients, subject, body, attachment, triggerCondition
- [x] 5.15 Add `snsMessageSchema` with fields: topicArn, subject, messageBody, messageAttributes
- [x] 5.16 Add `sqsMessageSchema` with fields: queueUrl, messageBody, delaySeconds, messageGroupId
- [x] 5.17 Add `updateScalarSchema` with fields: variableName, newValueExpression, valueType
- [x] 5.18 Add `webhookPostSchema` with fields: url, httpMethod, headers, body, timeout

## Task 6: Implement Report Category Schemas (4 schemas)

- [x] 6.1 Add `emailReportSchema` with fields: recipients, subject, bodyTemplate, format, includeDataAttachment
- [x] 6.2 Add `powerbiWriteSchema` with fields: workspaceName, datasetName, tableName, writeMode, authMethod
- [x] 6.3 Add `tableauWriteSchema` with fields: serverUrl, projectName, datasourceName, writeMode, authMethod
- [x] 6.4 Add `visualizeSchema` with fields: chartType, title, xAxisColumn, yAxisColumn, groupByColumn

## Task 7: Implement Custom Category Schemas (10 schemas)

- [x] 7.1 Add `conditionSchema` with fields: conditionExpression, conditionType, trueBranchLabel, falseBranchLabel
- [x] 7.2 Add `directorySchema` with fields: directoryPath, storageType, filePattern, recursive, action
- [x] 7.3 Add `dynamicInputSchema` with fields: inputSourceType, sourceExpression, refreshInterval
- [x] 7.4 Add `macroSchema` with fields: macroName, parameters, description
- [x] 7.5 Add `pipelineSchema` with fields: subPipelineName, executionMode, parameters, waitForCompletion
- [x] 7.6 Add `restApiSchema` with fields: url, httpMethod, headers, body, authType, timeout
- [x] 7.7 Add `runStoredProcedureSchema` with fields: database, schema, procedureName, parameters, timeout
- [x] 7.8 Add `scriptSchema` with fields: language, scriptCode, timeout, environmentVariables
- [x] 7.9 Add `sqlStatementSchema` with fields: database, schema, sqlCode, executionMode
- [x] 7.10 Add `todoSchema` with fields: taskDescription, assignee, priority, status

## Task 8: Implement Transform Category Schemas (2 schemas)

- [x] 8.1 Add `pivotSchema` with fields: groupByColumns, pivotColumn, valueColumn, aggregateFunction, fillNullValue
- [x] 8.2 Add `unpivotSchema` with fields: columnsToUnpivot, nameColumnLabel, valueColumnLabel, excludeNulls

## Task 9: Register All New Schemas in nodeConfigSchemas Array

- [x] 9.1 Add all 12 Prepare category schema constants to the `nodeConfigSchemas` array
- [x] 9.2 Add all 6 Join/Parse category schema constants to the `nodeConfigSchemas` array
- [x] 9.3 Add all 12 Logic category schema constants to the `nodeConfigSchemas` array
- [x] 9.4 Add all 18 Action category schema constants to the `nodeConfigSchemas` array
- [x] 9.5 Add all 4 Report category schema constants to the `nodeConfigSchemas` array
- [x] 9.6 Add all 10 Custom category schema constants to the `nodeConfigSchemas` array
- [x] 9.7 Add both Transform category schema constants (pivot, unpivot) to the `nodeConfigSchemas` array


